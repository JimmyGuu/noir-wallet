import { ASSET_PRICE_PORT, type AssetPriceSnapshot } from '@/core/prices/asset-price-channel'
import {
  ASSET_PRICE_SOURCE,
  findAssetPrice,
  parseAssetPriceReadModel,
  type AssetMarketHistoryRange,
  type AssetPriceQuote,
  type AssetPriceReadModel
} from '@/core/prices'
import { isFreshWalletAssetPrice } from '@/core/prices/asset-price'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import type { Network } from '@/types'
import {
  loadPageAssetMarketHistory,
  refreshPageAssetPrices,
  refreshPageSwapPrice,
  type PageAssetMarketHistoryResult
} from './page-market'

function mergeQuotesByFetchedAt(
  local: AssetPriceReadModel,
  incoming: AssetPriceReadModel
): AssetPriceReadModel {
  const quotes = new Map<string, AssetPriceQuote>()
  for (const quote of incoming.quotes) quotes.set(quote.assetId, quote)
  for (const quote of local.quotes) {
    const other = quotes.get(quote.assetId)
    if (!other || quote.fetchedAt >= other.fetchedAt) quotes.set(quote.assetId, quote)
  }
  const missingAssetIds = [
    ...new Set([...incoming.missingAssetIds, ...local.missingAssetIds])
  ].filter(assetId => !quotes.has(assetId))
  const quoteList = [...quotes.values()]
  const complete =
    missingAssetIds.length === 0 && quoteList.every(quote => quote.freshness === 'fresh')
  return parseAssetPriceReadModel({
    source: ASSET_PRICE_SOURCE,
    status: quoteList.length === 0 ? 'error' : complete ? 'ready' : 'partial',
    fetchedAt: Math.max(local.fetchedAt, incoming.fetchedAt),
    quotes: quoteList,
    missingAssetIds
  })
}

function parseAssetPriceSnapshot(value: unknown): AssetPriceSnapshot {
  if (!value || typeof value !== 'object') throw new Error('Invalid asset price snapshot')
  const { network, revision, prices } = value as AssetPriceSnapshot
  if (
    (network !== 'mainnet' && network !== 'testnet') ||
    !Number.isSafeInteger(revision) ||
    revision < 0
  )
    throw new Error('Invalid asset price snapshot')
  return Object.freeze({
    network,
    revision,
    prices: prices === null ? null : parseAssetPriceReadModel(prices)
  })
}

export class AssetPriceClient {
  private snapshot: AssetPriceSnapshot | null = null
  private closeConnection: (() => void) | undefined
  private reconnect: ReturnType<typeof setTimeout> | undefined
  private readonly listeners = new Set<() => void>()
  private readonly historyRequests = new Map<string, Promise<PageAssetMarketHistoryResult>>()

  private requestHistory(
    assetId: string,
    range: AssetMarketHistoryRange,
    action: 'read' | 'refresh'
  ) {
    const key = JSON.stringify([assetId, range, action])
    const current = this.historyRequests.get(key)
    if (current) return current
    const request = loadPageAssetMarketHistory(assetId, range, action).finally(() =>
      this.historyRequests.delete(key)
    )
    this.historyRequests.set(key, request)
    return request
  }

  async loadHistory(
    assetId: string,
    range: AssetMarketHistoryRange,
    onCached: (result: PageAssetMarketHistoryResult) => void
  ): Promise<PageAssetMarketHistoryResult> {
    const cached = await this.requestHistory(assetId, range, 'read').catch(() => null)
    if (cached) {
      if (cached.status === 'unsupported' || !cached.availableRanges.includes(range)) return cached
      if (cached.history?.freshness === 'fresh') return cached
      if (cached.history) onCached(cached)
    }
    try {
      const latest = await this.requestHistory(assetId, range, 'refresh')
      return latest.status === 'available' && !latest.history && cached?.history ? cached : latest
    } catch (error) {
      if (cached?.history) return cached
      throw error
    }
  }

  getSnapshot = () => this.snapshot

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    this.connect()
    return () => {
      this.listeners.delete(listener)
      if (this.listeners.size > 0) return
      this.closeConnection?.()
      clearTimeout(this.reconnect)
      this.reconnect = undefined
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', this.resume)
      }
    }
  }

  async refresh(network: Network, assetId?: string) {
    if (network !== DEFAULT_NETWORK) return null
    try {
      return this.applyLocalPrices(network, await refreshPageAssetPrices(assetId))
    } catch {
      return null
    }
  }

  async refreshSwapPrice(network: Network, assetId: string, swapTokenDecimals: number) {
    if (network !== DEFAULT_NETWORK) return null
    try {
      const current = this.snapshot?.network === network ? this.snapshot.prices : null
      return this.applyLocalPrices(
        network,
        await refreshPageSwapPrice(current, assetId, swapTokenDecimals)
      )
    } catch {
      return null
    }
  }

  private applyLocalPrices(
    network: Network,
    model: AssetPriceReadModel | null
  ): AssetPriceReadModel | null {
    if (!model) return null
    const local = this.snapshot?.network === network ? this.snapshot.prices : null
    if (model === local) return model
    let prices = model
    if (local) {
      try {
        prices = mergeQuotesByFetchedAt(local, model)
      } catch {
        prices = model
      }
    }
    const revision = this.snapshot?.network === network ? this.snapshot.revision : 0
    this.snapshot = Object.freeze({ network, revision, prices })
    this.listeners.forEach(listener => listener())
    return prices
  }

  async readFreshUsdPrice(network: Network, assetId: string): Promise<string | null> {
    const current = this.snapshot?.network === network ? this.snapshot.prices : null
    const cached = findAssetPrice(current, assetId)
    if (isFreshWalletAssetPrice(cached)) return cached.priceUsd
    const quote = findAssetPrice(await this.refresh(network, assetId), assetId)
    return isFreshWalletAssetPrice(quote) ? quote.priceUsd : null
  }

  private connect(): void {
    if (
      this.closeConnection ||
      this.reconnect ||
      this.listeners.size === 0 ||
      typeof document === 'undefined'
    ) {
      return
    }
    document.removeEventListener('visibilitychange', this.resume)
    const port = chrome.runtime.connect({ name: ASSET_PRICE_PORT })
    let revision = -1
    const notify = () => {
      if (this.closeConnection !== close) return
      try {
        port.postMessage(document.visibilityState === 'visible')
      } catch {}
    }
    const detach = () => {
      this.closeConnection = undefined
      document.removeEventListener('visibilitychange', notify)
    }
    const close = () => {
      detach()
      port.disconnect()
    }
    this.closeConnection = close
    port.onMessage.addListener((message: unknown) => {
      if (this.closeConnection !== close) return
      try {
        const incoming = parseAssetPriceSnapshot(message)
        if (incoming.revision <= revision) return
        if (revision === -1) notify()
        revision = incoming.revision
        if (incoming.prices === null && this.snapshot?.network === incoming.network) return
        const local = this.snapshot?.network === incoming.network ? this.snapshot.prices : null
        let prices = incoming.prices
        if (local && incoming.prices) {
          try {
            prices = mergeQuotesByFetchedAt(local, incoming.prices)
          } catch {
            prices = incoming.prices
          }
        }
        this.snapshot =
          prices === incoming.prices ? incoming : Object.freeze({ ...incoming, prices })
        this.listeners.forEach(listener => listener())
      } catch {}
    })
    document.addEventListener('visibilitychange', notify)
    port.onDisconnect.addListener(() => {
      void chrome.runtime.lastError
      if (this.closeConnection !== close) return
      detach()
      if (this.listeners.size > 0) {
        this.reconnect = setTimeout(() => {
          this.reconnect = undefined
          if (document.visibilityState === 'visible') this.connect()
          else document.addEventListener('visibilitychange', this.resume)
        }, 1_000)
      }
    })
  }

  private resume = () => {
    if (document.visibilityState === 'visible') this.connect()
  }
}

export const assetPriceClient = new AssetPriceClient()
