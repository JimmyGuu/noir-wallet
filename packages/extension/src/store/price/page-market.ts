import { getActiveChainEndpointSettings } from '@/core/chains/chain-endpoint-settings'
import { resolveEvmNetworkCatalog } from '@/core/chains/evm-runtime-config'
import {
  createInitialProductChainRegistry,
  parseAssetId,
  type AssetDefinitionInput
} from '@/core/chains/registry'
import { detectedEvmAssetToDefinition, userEvmAssetToDefinition } from '@/core/chains/user-assets'
import type { EvmNetworkConfig } from '@/config/networks'
import {
  ASSET_PRICE_FRESH_MS,
  ASSET_PRICE_SOURCE,
  findAssetPrice,
  isFreshWalletAssetPrice,
  parseAssetPriceReadModel,
  type AssetPriceQuote,
  type AssetPriceReadModel
} from '@/core/prices/asset-price'
import {
  type AssetMarketHistoryRange,
  type AssetMarketHistoryReadModel
} from '@/core/prices/asset-market-history'
import type { IntentsProtocolAssetPriceMapping } from '@/services/clients/near-intents/types'
import { createIntentsWalletAssetCatalog } from '@/services/clients/near-intents/assets/wallet'
import { ChromeDetectedEvmAssetCatalogRepository } from '@/infrastructure/chains/evm/chrome-detected-evm-asset-catalog'
import { ChromeUserEvmAssetCatalogRepository } from '@/infrastructure/chains/evm/chrome-user-evm-asset-catalog'
import { ChromeSwapTokenCatalogCacheRepository } from '@/infrastructure/persistence/chrome-swap-token-catalog-cache'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import { UnsupportedAssetMarketHistoryError } from '@/services/market/history'
import { FourMemeMarketClient } from '@/services/market/four-meme-market-client'
import { readDefiLlamaSwapPrice } from '@/services/market/defi-llama-swap-price'
import { fetchOneClickTokenCatalog } from '@/services/swap/catalog/one-click'
import { ChromeAssetPriceCacheScope } from './chrome-asset-price-cache-scope'
import { ChromeUserAssetDexPoolCacheRepository } from './chrome-user-asset-pool-cache'
import {
  createBackgroundAssetMarketHistoryService,
  createBackgroundAssetPriceService
} from './sources'

export type PageAssetMarketHistoryResult =
  | Readonly<{ status: 'unsupported' }>
  | Readonly<{
      status: 'available'
      history: AssetMarketHistoryReadModel | null
      availableRanges: readonly AssetMarketHistoryRange[]
    }>

interface PageMarketContext {
  readonly userEvmAssets: readonly AssetDefinitionInput[]
  readonly protocolAssets: readonly AssetDefinitionInput[]
  readonly protocolPriceMappings: readonly IntentsProtocolAssetPriceMapping[]
  readonly customEvmNetworks: readonly EvmNetworkConfig[]
}

const MAXIMUM_SWAP_PRICE_CACHE_ITEMS = 64
const SWAP_PRICE_RETRY_MS = 60_000
const swapPriceCache = new Map<string, { retryAt: number; quote: AssetPriceQuote | null }>()

async function readPageMarketContext(): Promise<PageMarketContext> {
  const networks = resolveEvmNetworkCatalog(DEFAULT_NETWORK, getActiveChainEndpointSettings())
  const customEvmNetworks = networks.filter(network => network.source === 'custom')
  const chains = createInitialProductChainRegistry(DEFAULT_NETWORK, customEvmNetworks)
  const [userAssets, detectedAssets] = await Promise.all([
    new ChromeUserEvmAssetCatalogRepository(DEFAULT_NETWORK, chains).list().catch(() => []),
    new ChromeDetectedEvmAssetCatalogRepository(DEFAULT_NETWORK, chains).list().catch(() => [])
  ])
  const userEvmAssets = Object.freeze([
    ...userAssets.map(userEvmAssetToDefinition),
    ...detectedAssets.map(detectedEvmAssetToDefinition)
  ])
  let protocolAssets: readonly AssetDefinitionInput[] = []
  let protocolPriceMappings: readonly IntentsProtocolAssetPriceMapping[] = []
  try {
    const snapshot = await new ChromeSwapTokenCatalogCacheRepository().readFresh()
    if (snapshot) {
      const catalog = createIntentsWalletAssetCatalog(snapshot.tokens, DEFAULT_NETWORK)
      protocolAssets = catalog.definitions
      protocolPriceMappings = catalog.priceMappings
    }
  } catch {
    protocolAssets = []
    protocolPriceMappings = []
  }
  return { userEvmAssets, protocolAssets, protocolPriceMappings, customEvmNetworks }
}

export async function loadPageAssetMarketHistory(
  assetId: string,
  range: AssetMarketHistoryRange,
  action: 'read' | 'refresh'
): Promise<PageAssetMarketHistoryResult> {
  const context = await readPageMarketContext()
  const history = createBackgroundAssetMarketHistoryService(
    DEFAULT_NETWORK,
    context.userEvmAssets,
    context.protocolAssets,
    context.protocolPriceMappings,
    context.customEvmNetworks
  )
  let supported = false
  try {
    supported = history.supportsAsset(assetId)
  } catch {
    throw new Error('Invalid asset market history request')
  }
  if (!supported) return { status: 'unsupported' }
  try {
    const result =
      action === 'read'
        ? await history.readCached(assetId, range)
        : await history.refresh(assetId, range)
    return {
      status: 'available',
      history: result,
      availableRanges: history.getAvailableRanges(assetId)
    }
  } catch (error) {
    if (error instanceof UnsupportedAssetMarketHistoryError) return { status: 'unsupported' }
    throw new Error('Asset market history unavailable')
  }
}

export async function refreshPageAssetPrices(
  assetId?: string
): Promise<AssetPriceReadModel | null> {
  const context = await readPageMarketContext()
  const scope = new ChromeAssetPriceCacheScope(DEFAULT_NETWORK)
  const service = createBackgroundAssetPriceService(
    DEFAULT_NETWORK,
    scope,
    new ChromeUserAssetDexPoolCacheRepository(scope),
    new FourMemeMarketClient(),
    context.userEvmAssets,
    context.protocolAssets,
    context.protocolPriceMappings,
    options => fetchOneClickTokenCatalog(options).then(response => response.value)
  )
  const target = assetId === undefined ? undefined : parseAssetId(assetId).id
  try {
    return await service.refresh(target)
  } catch {
    return service.readCached()
  }
}

function rememberSwapPrice(key: string, quote: AssetPriceQuote | null, now: number): void {
  const retryAt = Math.max(
    now + SWAP_PRICE_RETRY_MS,
    (quote?.sourceUpdatedAt ?? 0) + ASSET_PRICE_FRESH_MS
  )
  swapPriceCache.delete(key)
  swapPriceCache.set(key, { retryAt, quote })
  if (swapPriceCache.size > MAXIMUM_SWAP_PRICE_CACHE_ITEMS) {
    const oldest = swapPriceCache.keys().next().value
    if (oldest !== undefined) swapPriceCache.delete(oldest)
  }
}

function modelWithSwapQuote(
  current: AssetPriceReadModel | null,
  quote: AssetPriceQuote,
  now: number
): AssetPriceReadModel {
  const quotes = new Map((current?.quotes ?? []).map(item => [item.assetId, item]))
  const previous = quotes.get(quote.assetId)
  if (!previous || quote.sourceUpdatedAt >= previous.sourceUpdatedAt)
    quotes.set(quote.assetId, quote)
  const missingAssetIds = (current?.missingAssetIds ?? []).filter(id => !quotes.has(id))
  const quoteList = [...quotes.values()]
  const complete =
    missingAssetIds.length === 0 && quoteList.every(item => item.freshness === 'fresh')
  return parseAssetPriceReadModel({
    source: ASSET_PRICE_SOURCE,
    status: complete ? 'ready' : 'partial',
    fetchedAt: now,
    quotes: quoteList,
    missingAssetIds
  })
}

export async function refreshPageSwapPrice(
  current: AssetPriceReadModel | null,
  assetId: string,
  decimals: number,
  now = Date.now()
): Promise<AssetPriceReadModel | null> {
  const parsedId = parseAssetId(assetId).id
  const currentQuote = findAssetPrice(current, parsedId)
  const key = `${parsedId}:${decimals}`
  const cached = swapPriceCache.get(key)
  if (isFreshWalletAssetPrice(currentQuote, now) || (cached && now < cached.retryAt)) return current
  const incoming = await readDefiLlamaSwapPrice(parsedId, decimals, () => now).catch(() => null)
  const previous = cached?.quote ?? null
  const quote =
    incoming && (!previous || incoming.sourceUpdatedAt >= previous.sourceUpdatedAt)
      ? incoming
      : previous
  rememberSwapPrice(key, quote, now)
  return quote ? modelWithSwapQuote(current, quote, now) : current
}
