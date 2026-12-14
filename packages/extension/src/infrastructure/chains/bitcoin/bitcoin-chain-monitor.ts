import { listKeySourceAllowedAccountScopes } from '@/core/accounts/application'
import type { ChainEndpointSettings } from '@/core/chains/chain-endpoint-settings'
import { findChainEndpointOverride } from '@/core/chains/chain-endpoint-settings'
import type { ChainHostPorts, ChainMonitor } from '@/core/chains/module'
import { getBitcoinChainId } from '@/core/chains/registry'
import { readActiveStorageV2Snapshot } from '@/core/keyring/application/active-storage-v2-snapshot'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import { logger } from '@/lib/logger'
import {
  IndexedDbStorageV2Repository,
  IndexedDbTransactionRepository
} from '@/infrastructure/persistence/repositories'
import { getBitcoinNetworkConfig } from '@/config/networks'
import { BitcoinDiscoveryRefresher } from './bitcoin-discovery-refresh'
import { IndexedDbBitcoinDiscoveryRepository } from './bitcoin-discovery-repository'
import { createConfiguredBitcoinEsploraClient } from './bitcoin-configured-esplora'
import { IndexedDbBitcoinInputReservationRepository } from './bitcoin-input-reservation-repository'
import { BitcoinOwnedTransactionBalanceUpdater } from './bitcoin-owned-transaction-balance-updater'
import { BitcoinTransactionMonitor } from './bitcoin-transaction-monitor'

export const BITCOIN_TRANSACTION_MONITOR_ALARM = 'bitcoin-transaction-monitor-alarm'
const POLL_DELAY_MINUTES = 0.5

function bitcoinEsploraUrl(settings: unknown): string | undefined {
  if (!settings || typeof settings !== 'object') return undefined
  const override = findChainEndpointOverride(
    settings as ChainEndpointSettings,
    getBitcoinChainId(DEFAULT_NETWORK)
  )
  return override?.rpc?.protocol === 'bitcoin-esplora' ? override.rpc.url : undefined
}

async function loadBitcoinMonitorScopes(
  repository: Parameters<typeof readActiveStorageV2Snapshot>[0],
  chainId: string
) {
  const snapshot = await readActiveStorageV2Snapshot(repository)
  if (!snapshot) return Object.freeze([])
  return listKeySourceAllowedAccountScopes({
    chainId,
    family: 'bitcoin',
    keyDomains: snapshot.keyDomains,
    chainAccounts: snapshot.chainAccounts
  })
}

export function createBitcoinChainMonitor(ports: ChainHostPorts): ChainMonitor {
  const network = getBitcoinNetworkConfig(DEFAULT_NETWORK)
  const storageRepository = new IndexedDbStorageV2Repository()
  const discoveryRepository = new IndexedDbBitcoinDiscoveryRepository()
  const rpc = createConfiguredBitcoinEsploraClient(
    DEFAULT_NETWORK,
    bitcoinEsploraUrl(ports.readChainEndpointSettings())
  )
  const balanceUpdater = new BitcoinOwnedTransactionBalanceUpdater({
    storageRepository,
    discoveryRepository,
    chainId: network.chainId,
    onUpdated: scope => ports.notifyBitcoinBalanceChanged(scope)
  })
  const monitor = new BitcoinTransactionMonitor({
    repository: new IndexedDbTransactionRepository(),
    chainId: network.chainId,
    rpc,
    inputReservations: new IndexedDbBitcoinInputReservationRepository(),
    discoveryRepository,
    discoveryRefresher: new BitcoinDiscoveryRefresher({ rpc, concurrency: 1 }),
    requiredConfirmations: network.requiredConfirmations,
    onBalanceRefreshRequired: async ({ graph, observation }) => {
      const result = await balanceUpdater.applyObservation(observation)
      if (result.errors > 0) {
        logger.warn(
          'Bitcoin confirmation balance update was incomplete',
          graph.root.scope.keyDomainId,
          graph.root.scope.accountId
        )
      }
    }
  })

  async function poll() {
    const scopes = await loadBitcoinMonitorScopes(storageRepository, network.chainId)
    const result = await monitor.poll(scopes)
    if (result.errors > 0) {
      console.warn(`[Bitcoin Transaction Monitor] ${result.errors} observation(s) failed`)
    }
    if (result.checked > 0 || result.pendingReconciliation > 0 || result.errors > 0) {
      await ports.scheduleBitcoinMonitorAlarm({ delayInMinutes: POLL_DELAY_MINUTES })
    } else {
      await ports.clearBitcoinMonitorAlarm()
    }
    return result
  }

  return { init: poll, handleAlarm: poll }
}
