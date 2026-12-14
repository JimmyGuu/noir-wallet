import { readEnabledChainFeatureFlags } from '@/config/enabled-chain-feature-flags'
import { resolveNearRuntimeNetworkConfig } from '@/core/chains/solana-near-runtime-config'
import { CHAIN_MODULES } from '@/infrastructure/chains'
import { createChainModuleHost } from './chain-module-host'
import { createChainHostPorts } from './chain-host-ports'
import { createConfiguredNearRpcClient, NearTransactionMonitor } from '@/infrastructure/chains/near'
import {
  IndexedDbStorageV2Repository,
  IndexedDbTransactionRepository
} from '@/infrastructure/persistence/repositories'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import { NEAR_TRANSACTION_MONITOR_ALARM } from '@/core/transactions/monitor-alarms'
import type { ChainSolanaTransferController } from '@/core/chains/module'
import type { NativeTransferRecoveryResult } from '@/core/chains/native-transfer-controller'
import { loadTransactionMonitorScopes } from './transaction-monitor-scopes'
const POLL_DELAY_MINUTES = 0.5

function createMonitorAdapter(family: 'near' | 'solana', endpointSettings?: unknown) {
  const repository = new IndexedDbTransactionRepository()
  if (family === 'near') {
    const { chainId, rpcUrl } = resolveNearRuntimeNetworkConfig(DEFAULT_NETWORK, endpointSettings)
    return {
      chainId,
      alarm: NEAR_TRANSACTION_MONITOR_ALARM,
      label: 'NEAR',
      monitor: new NearTransactionMonitor({
        repository,
        chainId,
        rpc: createConfiguredNearRpcClient({ chainId, rpcUrl })
      })
    }
  }

  throw new Error('Solana transaction monitor is unavailable')
}

export function createBackgroundNativeTransactionMonitor(
  family: 'near' | 'solana',
  controller: { recoverSignedTransfers(): Promise<NativeTransferRecoveryResult> },
  endpointSettings?: unknown
) {
  const moduleMonitor = createChainModuleHost({
    modules: CHAIN_MODULES,
    enabledFlags: readEnabledChainFeatureFlags(),
    ports: createChainHostPorts({
      readSolanaTransferController: () =>
        family === 'solana' ? (controller as ChainSolanaTransferController) : null,
      readChainEndpointSettings: () => endpointSettings
    })
  }).monitorFor(family)
  if (moduleMonitor) {
    return {
      init: () => moduleMonitor.monitor.init(),
      handleAlarm: () => moduleMonitor.monitor.handleAlarm()
    }
  }
  const storageRepository = new IndexedDbStorageV2Repository()
  const { chainId, alarm, label, monitor } = createMonitorAdapter(family, endpointSettings)

  async function poll() {
    const recovery = await controller.recoverSignedTransfers()
    const scopes = await loadTransactionMonitorScopes(storageRepository, { chainId, family })
    const result = await monitor.poll(scopes)
    const errors = recovery.errors + result.errors
    if (errors > 0) console.warn(`[${label} Transaction Monitor] ${errors} observation(s) failed`)
    if (recovery.pending > 0 || result.checked > 0 || errors > 0) {
      await chrome.alarms.create(alarm, { delayInMinutes: POLL_DELAY_MINUTES })
    } else {
      await chrome.alarms.clear(alarm)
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
