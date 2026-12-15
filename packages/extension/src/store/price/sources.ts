import type { IntentsProtocolAssetPriceMapping } from '@/services/clients/near-intents/types'
import {
  getAssetPriceCacheStorageKey,
  resetAssetPriceCacheStorage,
  type ChromeAssetPriceCacheScope
} from './chrome-asset-price-cache-scope'
import { ChromeMarketHistoryCacheRepository } from './chrome-market-history-cache'
import { USER_ASSET_DEX_POOL_CACHE_STORAGE_KEY } from './chrome-user-asset-pool-cache'
import {
  getAssetMarketChangeSourceMappings,
  getAssetMarketHistorySourceMappings
} from '@/services/market/asset-market-source-mappings'
import { getAssetPriceSourceMappings } from '@/services/market/asset-price-mappings'
import {
  BackgroundAssetPriceService,
  type BatchPriceSource
} from '@/services/market/asset-price-service'
import type { EvmNetworkConfig } from '@/config/networks'
import type { Network } from '@/types'
import { getUserAssetDexPoolDiscoveryPolicy } from '@/services/market/user-asset-market-policy'
import { getUserAssetOneClickPriceMappings } from '@/services/market/user-asset-price-mappings'
import {
  createAssetRegistry,
  createBuildFeatureGatedChainRegistry,
  createInitialProductChainRegistry,
  filterAssetDefinitionsForChains,
  getBundledInitialProductAssetDefinitions,
  type AssetDefinitionInput
} from '@/core/chains/registry'
import { FourMemeAssetPriceService } from '@/services/market/four-meme-asset-price-service'
import type { FourMemeMarketClient } from '@/services/market/four-meme-market-client'
import { DexScreenerMarketChangeService } from '@/services/market/dex-screener-market-change-service'
import { parseMarketChangeCacheSnapshot } from '@/services/market/market-change-cache'
import {
  DefiLlamaMarketChangeService,
  getDefiLlamaMarketChangeMappings
} from '@/services/market/defi-llama-market-change-service'
import { AssetMarketHistoryService } from '@/services/market/asset-market-history-service'
import {
  DexScreenerPoolDiscoveryService,
  type UserAssetDexPoolCacheRepository
} from '@/services/market/dex-screener-pool-discovery-service'
import {
  OneClickAssetPriceService,
  parseAssetPriceCacheSnapshot,
  type AssetPriceCacheSnapshot
} from '@/services/market/one-click-asset-price-service'
import { readRheaBatchPrices } from '@/services/market/rhea-batch-prices'
import { UserAssetDexPriceService } from '@/services/market/user-asset-dex-price-service'
import {
  ASSET_PRICE_QUOTE_SOURCES,
  ASSET_PRICE_SOURCE,
  type AssetPriceReadModel
} from '@/core/prices'

const PRICE_CACHE_KEYS = {
  asset: 'asset_price_cache_v1',
  batch: 'rhea_asset_price_cache_v1',
  marketChange: 'asset_market_change_cache_v1',
  defiLlama: 'defi_llama_market_change_cache_v1',
  userAssetMarket: 'user_asset_market_cache_v1',
  fourMemeToken: 'four_meme_price_cache_v1',
  fourMemeQuote: 'four_meme_quote_price_cache_v1',
  userAssetOneClick: 'user_asset_one_click_price_cache_v1'
} as const

export function createBackgroundAssetPriceService(
  network: Network,
  scope: ChromeAssetPriceCacheScope,
  poolCache: UserAssetDexPoolCacheRepository,
  fourMeme: FourMemeMarketClient,
  userEvmAssets: readonly AssetDefinitionInput[] = [],
  protocolAssets: readonly AssetDefinitionInput[] = [],
  protocolPriceMappings: readonly IntentsProtocolAssetPriceMapping[] = [],
  readCatalog?: import('@/services/market/one-click-asset-price-service').OneClickAssetPriceServiceOptions['readCatalog']
): BackgroundAssetPriceService {
  const chains = createBuildFeatureGatedChainRegistry(createInitialProductChainRegistry(network))
  const userAssetIds = userEvmAssets.map(
    asset => `${asset.chainId}/${asset.namespace}:${asset.reference}`
  )
  const oneClickMappings = getUserAssetOneClickPriceMappings(userEvmAssets)
  const bnbTokenIds = userAssetIds.filter(assetId =>
    /^eip155:56\/erc20:0x[0-9a-f]{40}$/.test(assetId)
  )
  const assets = createAssetRegistry(
    chains,
    filterAssetDefinitionsForChains(
      [...getBundledInitialProductAssetDefinitions(network), ...protocolAssets],
      chains
    )
  )
  const priceMappings = getAssetPriceSourceMappings(network, assets, protocolPriceMappings)
  const defiLlamaMarketMappings = getDefiLlamaMarketChangeMappings(priceMappings)
  return new BackgroundAssetPriceService(
    new OneClickAssetPriceService({
      readCatalog,
      mappings: priceMappings,
      cache: scope.repository(PRICE_CACHE_KEYS.asset, parseAssetPriceCacheSnapshot)
    }),
    new DexScreenerMarketChangeService({
      mappings: getAssetMarketChangeSourceMappings(network, assets),
      cache: scope.repository(PRICE_CACHE_KEYS.marketChange, parseMarketChangeCacheSnapshot)
    }),
    defiLlamaMarketMappings.length === 0
      ? undefined
      : new DefiLlamaMarketChangeService({
          mappings: defiLlamaMarketMappings,
          cache: scope.repository(PRICE_CACHE_KEYS.defiLlama, parseMarketChangeCacheSnapshot)
        }),
    userAssetIds.length === 0
      ? undefined
      : new UserAssetDexPriceService({
          assetIds: userAssetIds,
          resolvePolicy: getUserAssetDexPoolDiscoveryPolicy,
          discovery: new DexScreenerPoolDiscoveryService({
            resolvePolicy: getUserAssetDexPoolDiscoveryPolicy,
            cache: poolCache
          }),
          poolCache,
          marketCache: scope.repository(
            PRICE_CACHE_KEYS.userAssetMarket,
            parseMarketChangeCacheSnapshot
          ),
          ...(network !== 'mainnet' || bnbTokenIds.length === 0
            ? {}
            : {
                fourMeme: new FourMemeAssetPriceService({
                  assetIds: bnbTokenIds,
                  client: fourMeme,
                  cache: scope.repository(
                    PRICE_CACHE_KEYS.fourMemeToken,
                    parseAssetPriceCacheSnapshot
                  ),
                  quotePriceCache: scope.repository(
                    PRICE_CACHE_KEYS.fourMemeQuote,
                    parseAssetPriceCacheSnapshot
                  )
                })
              }),
          ...(oneClickMappings.length === 0
            ? {}
            : {
                fallback: new OneClickAssetPriceService({
                  readCatalog,
                  mappings: oneClickMappings,
                  cache: scope.repository(
                    PRICE_CACHE_KEYS.userAssetOneClick,
                    parseAssetPriceCacheSnapshot
                  )
                })
              })
        }),
    network === 'mainnet'
      ? rheaBatchPriceSource(
          new Set(assets.list().map(entry => entry.asset.id)),
          new Set(userAssetIds),
          scope.repository(PRICE_CACHE_KEYS.batch, parseAssetPriceCacheSnapshot)
        )
      : undefined
  )
}

function rheaBatchPriceSource(
  bundledAssetIds: ReadonlySet<string>,
  userAssetIds: ReadonlySet<string>,
  cache: {
    get(): Promise<AssetPriceCacheSnapshot | null>
    put(snapshot: AssetPriceCacheSnapshot): Promise<void>
  }
): BatchPriceSource {
  return {
    bundledAssetIds,
    userAssetIds,
    read: readRheaBatchPrices,
    cache: {
      async get() {
        const snapshot = await cache.get()
        if (!snapshot) return null
        const quotes = snapshot.quotes.map(quote =>
          Object.freeze({
            assetId: quote.assetId,
            source: ASSET_PRICE_QUOTE_SOURCES.rheaBatch,
            priceUsd: quote.priceUsd,
            sourceUpdatedAt: quote.sourceUpdatedAt,
            fetchedAt: quote.sourceUpdatedAt,
            freshness: 'fresh' as const
          })
        )
        return Object.freeze({
          source: ASSET_PRICE_SOURCE,
          status: quotes.length === 0 ? 'error' : 'ready',
          fetchedAt: snapshot.fetchedAt,
          quotes: Object.freeze(quotes),
          missingAssetIds: Object.freeze([])
        }) satisfies AssetPriceReadModel
      },
      async put(model) {
        await cache.put({
          version: 1,
          fetchedAt: model.fetchedAt,
          quotes: model.quotes.map(quote => ({
            assetId: quote.assetId,
            priceUsd: quote.priceUsd,
            sourceUpdatedAt: quote.fetchedAt
          }))
        })
      }
    }
  }
}

export function clearUserAssetPriceCaches(): Promise<void> {
  const keys = [
    USER_ASSET_DEX_POOL_CACHE_STORAGE_KEY,
    PRICE_CACHE_KEYS.userAssetMarket,
    PRICE_CACHE_KEYS.userAssetOneClick,
    PRICE_CACHE_KEYS.fourMemeToken,
    PRICE_CACHE_KEYS.fourMemeQuote,
    PRICE_CACHE_KEYS.defiLlama
  ]
  return resetAssetPriceCacheStorage([
    'coin_gecko_market_change_cache_v1',
    ...keys.flatMap(key => [
      key,
      getAssetPriceCacheStorageKey('mainnet', key),
      getAssetPriceCacheStorageKey('testnet', key)
    ])
  ])
}

export function createBackgroundAssetMarketHistoryService(
  network: Network,
  userEvmAssets: readonly AssetDefinitionInput[] = [],
  protocolAssets: readonly AssetDefinitionInput[] = [],
  protocolPriceMappings: readonly IntentsProtocolAssetPriceMapping[] = [],
  customEvmNetworks: readonly EvmNetworkConfig[] = [],
  isCurrent?: () => boolean
): AssetMarketHistoryService {
  const chains = createBuildFeatureGatedChainRegistry(
    createInitialProductChainRegistry(network, customEvmNetworks)
  )
  const assets = createAssetRegistry(
    chains,
    filterAssetDefinitionsForChains(
      [
        ...getBundledInitialProductAssetDefinitions(network, customEvmNetworks),
        ...protocolAssets,
        ...userEvmAssets
      ],
      chains
    )
  )
  return new AssetMarketHistoryService({
    mappings: getAssetMarketHistorySourceMappings(network, assets, protocolPriceMappings),
    cache: new ChromeMarketHistoryCacheRepository(isCurrent)
  })
}
