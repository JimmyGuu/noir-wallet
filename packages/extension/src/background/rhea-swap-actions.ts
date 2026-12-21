import type { AccountContextInvalidation } from './account-context-transition'
import { readBoundSwapBuild } from './protocols/transfer-binding'
import type { RheaSwapTransactionBinding } from '@/core/transactions/domain'
import type { ChainEndpointSettings } from '@/core/chains/chain-endpoint-settings'
import { resolveSolanaRuntimeNetworkConfig } from '@/core/chains/solana-near-runtime-config'
import { createConfiguredSolanaRpcClient } from '@/infrastructure/chains/solana'
import { EvmMultichainSigningClient } from '@/infrastructure/keyring/multichain/evm-signing-client'
import {
  IndexedDbStorageV2Repository,
  IndexedDbTransactionRepository
} from '@/infrastructure/persistence/repositories'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import { credentialSession } from './credential-session'
import { createEvmMessageExecution } from './evm-message-execution'
import { createSolanaSigner } from './native-signing'
import { SOLANA_TRANSACTION_MONITOR_ALARM } from './native-transaction-monitor'
import { loadActiveSolanaTransferContext } from './solana-transfer'
import { createRheaOrderExecution, parsePendingOrder } from './rhea-swap-order'
import { ChromeSessionRheaSwapPendingStore } from './rhea-swap-pending-store'
import type { RheaSwapService } from './rhea-swap-service'
import { createTransactionExecution, parsePendingTransaction } from './rhea-swap-transaction'
import { RHEA_SWAP_TRANSACTION_MONITOR_ALARM } from './rhea-swap-transaction-monitor'

export function createRheaSwapActions(
  service: RheaSwapService,
  settings: ChainEndpointSettings | undefined,
  enabled: { solana: boolean }
) {
  const storage = new IndexedDbStorageV2Repository()
  const repository = new IndexedDbTransactionRepository()
  const monitor = (alarm?: string) => async () => {
    await chrome.alarms.create(RHEA_SWAP_TRANSACTION_MONITOR_ALARM, { delayInMinutes: 0.1 })
    if (alarm) await chrome.alarms.create(alarm, { delayInMinutes: 0.1 })
  }
  const order = createRheaOrderExecution({
    service,
    repository,
    execution: createEvmMessageExecution(
      new EvmMultichainSigningClient({ credentials: credentialSession })
    ),
    pending: new ChromeSessionRheaSwapPendingStore('evm', parsePendingOrder),
    scheduleMonitoring: monitor()
  })
  function transactionAction() {
    const network = resolveSolanaRuntimeNetworkConfig(DEFAULT_NETWORK, settings)
    const rpc = createConfiguredSolanaRpcClient({
      chainId: network.chainId,
      rpcUrl: network.rpcUrl
    })
    return createTransactionExecution({
      service,
      repository,
      rpc,
      signer: createSolanaSigner(rpc),
      pending: new ChromeSessionRheaSwapPendingStore('solana', parsePendingTransaction),
      loadContext: () => loadActiveSolanaTransferContext(storage, network.chainId),
      scheduleMonitoring: monitor(SOLANA_TRANSACTION_MONITOR_ALARM)
    })
  }
  const actions = {
    'evm-signature': { kind: 'message', execution: order },
    'solana-transaction': enabled.solana && { kind: 'transaction', execution: transactionAction() }
  } as const
  const executions = Object.values(actions).flatMap(action => (action ? [action.execution] : []))
  function resolve(kind: string) {
    const action =
      Object.prototype.hasOwnProperty.call(actions, kind) && actions[kind as keyof typeof actions]
    if (!action) throw new Error('RHEA Swap execution is unavailable')
    return action
  }
  return {
    order,
    async hasSignedPending(handle: string) {
      return (await Promise.all(executions.map(item => item.hasSignedPending(handle)))).some(
        Boolean
      )
    },
    recoveries: executions.map(execution => execution.recoverSigned),
    async invalidate(request?: AccountContextInvalidation) {
      await Promise.all(
        executions.map(execution =>
          execution.invalidate(scope => {
            if (!request) return true
            const matches =
              request.scope.walletId === scope.keyDomainId &&
              request.scope.accountId === scope.accountId
            return request.mode === 'scope' ? matches : !matches
          })
        )
      )
    },
    async prepare(handle: string, binding: RheaSwapTransactionBinding, mode: unknown) {
      const { build } = await readBoundSwapBuild(service, binding)
      const action = resolve(build.execution.kind)
      return { kind: action.kind, review: await action.execution.prepare(handle, binding, mode) }
    },
    async confirm(handle: string, fingerprint: string, validate: () => Promise<void>) {
      const { execution } = await service.readPreparedBuild(handle, true)
      return resolve(execution.kind).execution.confirm(handle, fingerprint, { validate })
    },
    async cancel(handle: string) {
      await Promise.all(executions.map(execution => execution.cancel(handle)))
    }
  }
}
