import Big from 'big.js'
import {
  ASSET_MARKET_CHANGE_SOURCES,
  ASSET_PRICE_QUOTE_SOURCES,
  ASSET_PRICE_SOURCE,
  type AssetPriceQuote,
  type AssetPriceReadModel
} from '@/core/prices'
import {
  ASSET_PRICE_EXPIRES_MS,
  ASSET_PRICE_FRESH_MS,
  assetPriceAgeTimestamp,
  isRheaBatchPrice
} from '@/core/prices/asset-price'
import type { DexScreenerMarketChangeService } from './dex-screener-market-change-service'
import type { MarketChangeReadModel } from './market-change-cache'
import type { DefiLlamaMarketChangeService } from './defi-llama-market-change-service'
import type { OneClickAssetPriceService } from './one-click-asset-price-service'
import type { readRheaBatchPrices } from './rhea-batch-prices'
import type { UserAssetDexPriceService } from './user-asset-dex-price-service'

const MAXIMUM_MARKET_PRICE_DIVERGENCE = new Big('0.05')

export function mergeAssetMarketChanges(
  prices: AssetPriceReadModel,
  market: MarketChangeReadModel,
  preservePriceFor?: ReadonlySet<string>
): AssetPriceReadModel {
  const expectedAssetIds = [
    ...new Set([
      ...prices.quotes.map(quote => quote.assetId),
      ...prices.missingAssetIds,
      ...market.quotes.map(quote => quote.assetId),
      ...market.missingAssetIds
    ])
  ]
  const priceByAsset = new Map(prices.quotes.map(quote => [quote.assetId, quote]))
  const changes = new Map(market.quotes.map(quote => [quote.assetId, quote]))
  const quotes = expectedAssetIds.flatMap(assetId => {
    const quote = priceByAsset.get(assetId)
    const change = changes.get(assetId)
    if (!change) return quote ? [quote] : []
    const price = quote ? new Big(quote.priceUsd) : null
    const observedPrice = new Big(change.observedPriceUsd)
    const agreesWithOneClick =
      price === null ||
      observedPrice.minus(price).abs().div(price).lte(MAXIMUM_MARKET_PRICE_DIVERGENCE)
    if (change.freshness === 'fresh' && agreesWithOneClick && !preservePriceFor?.has(assetId)) {
      return [
        Object.freeze({
          assetId,
          source: ASSET_PRICE_QUOTE_SOURCES.dexScreener,
          priceUsd: change.observedPriceUsd,
          sourceUpdatedAt: change.fetchedAt,
          fetchedAt: change.fetchedAt,
          freshness: 'fresh' as const,
          marketChange: Object.freeze({
            source: ASSET_MARKET_CHANGE_SOURCES.dexScreener,
            percent24h: change.percent24h,
            fetchedAt: change.fetchedAt,
            freshness: change.freshness
          })
        })
      ]
    }
    if (!quote) return []
    if (!agreesWithOneClick) return [quote]
    return [
      Object.freeze({
        ...quote,
        marketChange: Object.freeze({
          source: ASSET_MARKET_CHANGE_SOURCES.dexScreener,
          percent24h: change.percent24h,
          fetchedAt: change.fetchedAt,
          freshness: change.freshness
        })
      })
    ]
  })
  const quotedAssetIds = new Set(quotes.map(quote => quote.assetId))
  const missingAssetIds = expectedAssetIds.filter(assetId => !quotedAssetIds.has(assetId))
  const status =
    quotes.length === 0
      ? ('error' as const)
      : missingAssetIds.length > 0 || quotes.some(quote => quote.freshness === 'stale')
        ? ('partial' as const)
        : ('ready' as const)
  return Object.freeze({
    source: prices.source,
    status,
    fetchedAt: Math.max(prices.fetchedAt, market.fetchedAt),
    quotes: Object.freeze(quotes),
    missingAssetIds: Object.freeze(missingAssetIds)
  })
}

export function mergeAssetPriceModels(
  primary: AssetPriceReadModel,
  additional: AssetPriceReadModel
): AssetPriceReadModel {
  const quotes = Object.freeze([...primary.quotes, ...additional.quotes])
  if (new Set(quotes.map(quote => quote.assetId)).size !== quotes.length) {
    throw new Error('Asset price sources returned duplicate AssetIds')
  }
  const quoted = new Set(quotes.map(quote => quote.assetId))
  const missingAssetIds = Object.freeze(
    [...new Set([...primary.missingAssetIds, ...additional.missingAssetIds])].filter(
      assetId => !quoted.has(assetId)
    )
  )
  return Object.freeze({
    source: primary.source,
    status:
      quotes.length === 0
        ? 'error'
        : missingAssetIds.length > 0 || quotes.some(quote => quote.freshness === 'stale')
          ? 'partial'
          : 'ready',
    fetchedAt: Math.max(primary.fetchedAt, additional.fetchedAt),
    quotes,
    missingAssetIds
  })
}

export function mergeDefiLlamaMarketChanges(
  prices: AssetPriceReadModel,
  market: MarketChangeReadModel
): AssetPriceReadModel {
  const changes = new Map(market.quotes.map(quote => [quote.assetId, quote]))
  const quotes = Object.freeze(
    prices.quotes.map(quote => {
      if (quote.marketChange) return quote
      const change = changes.get(quote.assetId)
      if (!change) return quote
      const price = new Big(quote.priceUsd)
      const observedPrice = new Big(change.observedPriceUsd)
      if (observedPrice.minus(price).abs().div(price).gt(MAXIMUM_MARKET_PRICE_DIVERGENCE)) {
        return quote
      }
      return Object.freeze({
        ...quote,
        marketChange: Object.freeze({
          source: ASSET_MARKET_CHANGE_SOURCES.defiLlama,
          percent24h: change.percent24h,
          fetchedAt: change.fetchedAt,
          freshness: change.freshness
        })
      })
    })
  )
  return Object.freeze({
    ...prices,
    fetchedAt: Math.max(prices.fetchedAt, market.fetchedAt),
    quotes
  })
}

export interface BatchPriceSource {
  readonly bundledAssetIds: ReadonlySet<string>
  readonly userAssetIds: ReadonlySet<string>
  readonly read: typeof readRheaBatchPrices
  readonly cache: {
    get(): Promise<AssetPriceReadModel | null>
    put(model: AssetPriceReadModel): Promise<void>
  }
}

function buildAssetPriceModel(
  quotes: readonly AssetPriceQuote[],
  expectedIds: ReadonlySet<string>,
  fetchedAt: number
): AssetPriceReadModel {
  const quoted = new Set(quotes.map(quote => quote.assetId))
  const missingAssetIds = Object.freeze([...expectedIds].filter(assetId => !quoted.has(assetId)))
  return Object.freeze({
    source: ASSET_PRICE_SOURCE,
    status:
      quotes.length === 0
        ? 'error'
        : missingAssetIds.length > 0 || quotes.some(quote => quote.freshness === 'stale')
          ? 'partial'
          : 'ready',
    fetchedAt,
    quotes: Object.freeze(quotes),
    missingAssetIds
  })
}

function ageBatchQuote(quote: AssetPriceQuote, now: number): AssetPriceQuote | null {
  if (!isRheaBatchPrice(quote)) return null
  const age = now - assetPriceAgeTimestamp(quote)
  if (age < -ASSET_PRICE_FRESH_MS || age > ASSET_PRICE_EXPIRES_MS) return null
  return age > ASSET_PRICE_FRESH_MS && quote.freshness === 'fresh'
    ? Object.freeze({ ...quote, freshness: 'stale' })
    : quote
}

export function preferBatchPrices(
  prices: AssetPriceReadModel,
  batch: ReadonlyMap<string, AssetPriceQuote>
): AssetPriceReadModel {
  if (batch.size === 0) return prices
  const quotes = new Map(prices.quotes.map(quote => [quote.assetId, quote]))
  let fetchedAt = prices.fetchedAt
  for (const [assetId, price] of batch) {
    const fallback = quotes.get(assetId)
    if (price.freshness === 'stale' && fallback?.freshness === 'fresh') continue
    const marketChange = fallback?.marketChange
    const agrees =
      fallback !== undefined &&
      new Big(fallback.priceUsd)
        .minus(price.priceUsd)
        .abs()
        .div(price.priceUsd)
        .lte(MAXIMUM_MARKET_PRICE_DIVERGENCE)
    quotes.set(assetId, marketChange && agrees ? Object.freeze({ ...price, marketChange }) : price)
    fetchedAt = Math.max(fetchedAt, price.fetchedAt)
  }
  return buildAssetPriceModel([...quotes.values()], new Set(prices.missingAssetIds), fetchedAt)
}

export class BackgroundAssetPriceService {
  constructor(
    private readonly prices: Pick<
      OneClickAssetPriceService,
      'readCached' | 'refresh' | 'refreshExcluding'
    >,
    private readonly market: Pick<DexScreenerMarketChangeService, 'readCached' | 'refresh'>,
    private readonly defiLlamaMarket?: Pick<DefiLlamaMarketChangeService, 'readCached' | 'refresh'>,
    private readonly userAssets?: Pick<
      UserAssetDexPriceService,
      'hasAsset' | 'readCached' | 'refresh'
    >,
    private readonly batch?: BatchPriceSource
  ) {}

  readCached(): Promise<AssetPriceReadModel> {
    return this.load(false)
  }

  refresh(assetId?: string): Promise<AssetPriceReadModel> {
    return this.load(true, assetId)
  }

  private async loadBatchPrices(
    assetIds: readonly string[]
  ): Promise<ReadonlyMap<string, AssetPriceQuote>> {
    const source = this.batch
    if (!source) return new Map()
    const [cached, incoming] = await Promise.all([
      source.cache.get().catch(() => null),
      assetIds.length ? source.read(assetIds).catch(() => []) : []
    ])
    const now = Date.now()
    const prices = new Map<string, AssetPriceQuote>()
    const requested = new Set(assetIds)
    for (const quote of cached?.quotes ?? []) {
      if (!source.bundledAssetIds.has(quote.assetId) && !source.userAssetIds.has(quote.assetId))
        continue
      const current = ageBatchQuote(quote, now)
      if (current) prices.set(quote.assetId, current)
    }
    let changed = false
    for (const quote of incoming) {
      if (!requested.has(quote.assetId)) continue
      const current = ageBatchQuote(quote, now)
      const previous = prices.get(quote.assetId)
      if (
        !current ||
        (previous && assetPriceAgeTimestamp(previous) >= assetPriceAgeTimestamp(current))
      ) {
        continue
      }
      prices.set(quote.assetId, current)
      changed = true
    }
    if (changed) {
      await source.cache
        .put(buildAssetPriceModel([...prices.values()], new Set(), now))
        .catch(() => {})
    }
    return prices
  }

  private async load(refresh: boolean, assetId?: string): Promise<AssetPriceReadModel> {
    const targetedUserAsset = assetId !== undefined && this.userAssets?.hasAsset(assetId)
    const refreshBundled = refresh && !targetedUserAsset
    const refreshUser = refresh && (assetId === undefined || targetedUserAsset === true)
    const batch = await this.loadBatchPrices([
      ...(refreshBundled ? (this.batch?.bundledAssetIds ?? []) : []),
      ...(refreshUser ? (assetId ? [assetId] : [...(this.batch?.userAssetIds ?? [])]) : [])
    ])
    const freshBatch = new Map([...batch].filter(([, quote]) => quote.freshness === 'fresh'))
    const covered = new Set(freshBatch.keys())
    const [priceResult, dexResult, changeResult, userResult] = await Promise.allSettled([
      refreshBundled
        ? this.prices.refreshExcluding(covered).catch(() => this.prices.readCached())
        : this.prices.readCached(),
      refreshBundled
        ? this.market.refresh().catch(() => this.market.readCached())
        : this.market.readCached(),
      refreshBundled
        ? this.defiLlamaMarket?.refresh(freshBatch).catch(() => this.defiLlamaMarket?.readCached())
        : this.defiLlamaMarket?.readCached(),
      refreshUser
        ? this.userAssets
            ?.refresh(assetId, covered.size ? covered : undefined)
            .catch(() => this.userAssets?.readCached())
        : this.userAssets?.readCached()
    ])
    if (
      priceResult.status === 'rejected' &&
      dexResult.status === 'rejected' &&
      batch.size === 0 &&
      (userResult.status === 'rejected' || !userResult.value)
    ) {
      throw priceResult.reason
    }
    const prices: AssetPriceReadModel =
      priceResult.status === 'fulfilled'
        ? priceResult.value
        : {
            source: ASSET_PRICE_SOURCE,
            status: 'error',
            fetchedAt: 0,
            quotes: [],
            missingAssetIds: []
          }
    const dex = dexResult.status === 'fulfilled' ? dexResult.value : undefined
    const change = changeResult.status === 'fulfilled' ? changeResult.value : undefined
    const userAssets = userResult.status === 'fulfilled' ? userResult.value : undefined
    const bundledFresh = new Map<string, AssetPriceQuote>()
    const bundledStale = new Map<string, AssetPriceQuote>()
    const userBatch = new Map<string, AssetPriceQuote>()
    for (const [id, quote] of batch) {
      if (this.batch?.userAssetIds.has(id)) userBatch.set(id, quote)
      else if (quote.freshness === 'fresh') bundledFresh.set(id, quote)
      else bundledStale.set(id, quote)
    }
    const preferred = preferBatchPrices(prices, bundledFresh)
    const bundledFallback = dex ? mergeAssetMarketChanges(preferred, dex, covered) : preferred
    const bundledPrices = preferBatchPrices(bundledFallback, bundledStale)
    const bundled = change ? mergeDefiLlamaMarketChanges(bundledPrices, change) : bundledPrices
    if (!userAssets && userBatch.size === 0) return bundled
    const user = userAssets ?? buildAssetPriceModel([], this.batch?.userAssetIds ?? new Set(), 0)
    return mergeAssetPriceModels(bundled, preferBatchPrices(user, userBatch))
  }
}
