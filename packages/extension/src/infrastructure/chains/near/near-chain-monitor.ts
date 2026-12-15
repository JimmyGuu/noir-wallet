import { listKeySourceAllowedAccountScopes } from '@/core/accounts/application'
import type { ChainHostPorts, ChainMonitor } from '@/core/chains/module'
import { resolveNearRuntimeNetworkConfig } from '@/core/chains/solana-near-runtime-config'
import { readActiveStorageV2Snapshot } from '@/core/keyring/application/active-storage-v2-snapshot'
import {
  IndexedDbStorageV2Repository,
  IndexedDbTransactionRepository
} from '@/infrastructure/persistence/repositories'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import { createConfiguredNearRpcClient } from './near-configured-rpc-client'
import { NearTransactionMonitor } from './near-transaction-monitor'

const POLL_DELAY_MINUTES = 0.5

async function loadNearMonitorScopes(
  repository: Parameters<typeof readActiveStorageV2Snapshot>[0],
  chainId: string
) {
  const snapshot = await readActiveStorageV2Snapshot(repository)
  if (!snapshot) return Object.freeze([])
  return listKeySourceAllowedAccountScopes({
    chainId,
    family: 'near',
    keyDomains: snapshot.keyDomains,
    chainAccounts: snapshot.chainAccounts
  })
}

export function createNearChainMonitor(ports: ChainHostPorts): ChainMonitor {
  const { chainId, rpcUrl } = resolveNearRuntimeNetworkConfig(
    DEFAULT_NETWORK,
    ports.readChainEndpointSettings()
  )
  const storageRepository = new IndexedDbStorageV2Repository()
  const monitor = new NearTransactionMonitor({
    repository: new IndexedDbTransactionRepository(),
    chainId,
    rpc: createConfiguredNearRpcClient({ chainId, rpcUrl })
  })

  async function poll() {
    const controller = ports.readNearTransferController()
    if (!controller) throw new Error('NEAR transaction monitor is unavailable')
    const recovery = await controller.recoverSignedTransfers()
    const scopes = await loadNearMonitorScopes(storageRepository, chainId)
    const result = await monitor.poll(scopes)
    const errors = recovery.errors + result.errors
    if (errors > 0) console.warn(`[NEAR Transaction Monitor] ${errors} observation(s) failed`)
    if (recovery.pending > 0 || result.checked > 0 || errors > 0) {
      await ports.scheduleNearMonitorAlarm({ delayInMinutes: POLL_DELAY_MINUTES })
    } else {
      await ports.clearNearMonitorAlarm()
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
