import { listKeySourceAllowedAccountScopes } from '@/core/accounts/application'
import type { ChainHostPorts, ChainMonitor } from '@/core/chains/module'
import { resolveSolanaRuntimeNetworkConfig } from '@/core/chains/solana-near-runtime-config'
import { readActiveStorageV2Snapshot } from '@/core/keyring/application/active-storage-v2-snapshot'
import {
  IndexedDbStorageV2Repository,
  IndexedDbTransactionRepository
} from '@/infrastructure/persistence/repositories'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import { createConfiguredSolanaRpcClient } from './solana-configured-rpc-client'
import { SolanaTransactionMonitor } from './solana-transaction-monitor'

const POLL_DELAY_MINUTES = 0.5

async function loadSolanaMonitorScopes(
  repository: Parameters<typeof readActiveStorageV2Snapshot>[0],
  chainId: string
) {
  const snapshot = await readActiveStorageV2Snapshot(repository)
  if (!snapshot) return Object.freeze([])
  return listKeySourceAllowedAccountScopes({
    chainId,
    family: 'solana',
    keyDomains: snapshot.keyDomains,
    chainAccounts: snapshot.chainAccounts
  })
}

export function createSolanaChainMonitor(ports: ChainHostPorts): ChainMonitor {
  const { chainId, rpcUrl } = resolveSolanaRuntimeNetworkConfig(
    DEFAULT_NETWORK,
    ports.readChainEndpointSettings()
  )
  const storageRepository = new IndexedDbStorageV2Repository()
  const monitor = new SolanaTransactionMonitor({
    repository: new IndexedDbTransactionRepository(),
    chainId,
    rpc: createConfiguredSolanaRpcClient({ chainId, rpcUrl })
  })

  async function poll() {
    const controller = ports.readSolanaTransferController()
    if (!controller) throw new Error('Solana transaction monitor is unavailable')
    const recovery = await controller.recoverSignedTransfers()
    const scopes = await loadSolanaMonitorScopes(storageRepository, chainId)
    const result = await monitor.poll(scopes)
    const errors = recovery.errors + result.errors
    if (errors > 0) console.warn(`[Solana Transaction Monitor] ${errors} observation(s) failed`)
    if (recovery.pending > 0 || result.checked > 0 || errors > 0) {
      await ports.scheduleSolanaMonitorAlarm({ delayInMinutes: POLL_DELAY_MINUTES })
    } else {
      await ports.clearSolanaMonitorAlarm()
    }
    return Object.freeze({
      checked: result.checked + recovery.attempted,
      applied: result.applied + recovery.broadcast,
      unchanged: result.unchanged + recovery.pending,
      errors
    })
  }

  return { init: poll, handleAlarm: poll }
}
