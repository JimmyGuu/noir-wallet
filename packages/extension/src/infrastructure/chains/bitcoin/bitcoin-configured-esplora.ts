import { getBitcoinNetworkConfig } from '@/config/networks'
import { resolveBitcoinRpcEndpointOptions } from '../shared/managed-rpc-endpoints'
import type { Network } from '@/types'
import { createBitcoinEsploraFailoverClient } from './bitcoin-esplora-failover-client'
import { createBitcoinEsploraClient } from './bitcoin-esplora-client'
import type {
  BitcoinActivityHistoryRpc,
  BitcoinDiscoveryRpc,
  BitcoinTransactionRpc
} from './bitcoin-esplora-client'

type ConfiguredBitcoinEsploraClient = BitcoinDiscoveryRpc &
  BitcoinTransactionRpc &
  BitcoinActivityHistoryRpc

const bundledBitcoinClients = new Map<string, ConfiguredBitcoinEsploraClient>()
const customBitcoinClients = new Map<string, ConfiguredBitcoinEsploraClient>()

interface ConfiguredBitcoinEsploraEndpoint {
  readonly id: string
  readonly baseUrl: string
}

function normalizeBitcoinEsploraBaseUrl(baseUrl: string): string {
  const normalized = new URL(baseUrl)
  if (!normalized.pathname.endsWith('/')) normalized.pathname += '/'
  return normalized.toString()
}

export function resolveConfiguredBitcoinEsploraEndpoints(
  network: Network,
  customBaseUrl?: string
): readonly ConfiguredBitcoinEsploraEndpoint[] {
  const bundledEndpoints = resolveBitcoinRpcEndpointOptions(network)
  if (customBaseUrl === undefined) return bundledEndpoints

  const normalizedCustomUrl = normalizeBitcoinEsploraBaseUrl(customBaseUrl)
  const matchingBundledEndpoint = bundledEndpoints.find(
    endpoint => normalizeBitcoinEsploraBaseUrl(endpoint.baseUrl) === normalizedCustomUrl
  )
  return [matchingBundledEndpoint ?? { id: 'custom', baseUrl: normalizedCustomUrl }]
}

export function createConfiguredBitcoinEsploraClient(
  network: Network,
  customBaseUrl?: string
): ConfiguredBitcoinEsploraClient {
  const config = getBitcoinNetworkConfig(network)
  if (customBaseUrl !== undefined) {
    const normalizedCustomUrl = normalizeBitcoinEsploraBaseUrl(customBaseUrl)
    const cacheKey = `${network}:${normalizedCustomUrl}`
    const existing = customBitcoinClients.get(cacheKey)
    if (existing) return existing
    const client = createBitcoinEsploraClient({
      chainId: config.chainId,
      baseUrl: normalizedCustomUrl,
      timeoutMs: 5_000
    })
    customBitcoinClients.set(cacheKey, client)
    return client
  }
  const cacheKey = `${network}:${JSON.stringify(resolveConfiguredBitcoinEsploraEndpoints(network))}`
  const existing = bundledBitcoinClients.get(cacheKey)
  if (existing) return existing
  const endpoints = resolveConfiguredBitcoinEsploraEndpoints(network)
  const client = createBitcoinEsploraFailoverClient({
    chainId: config.chainId,
    endpoints,
    timeoutMs: 5_000
  })
  bundledBitcoinClients.set(cacheKey, client)
  return client
}
