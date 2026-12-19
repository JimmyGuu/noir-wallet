import Big from '@/lib/big'
import { getEvmNetworkConfigs } from '@/config/networks'
import {
  getBitcoinChainId,
  getZcashChainId
} from '@/core/chains/registry/product-chain-definitions'
import {
  resolveIntentsEvmAssets,
  resolveIntentsEvmChainId,
  isDeprecatedIntentsToken
} from '@/core/services/intents-evm-assets'
import { resolveIntentsWalletAsset } from '@/core/services/intents-wallet-assets'
import type { QuoteParams, QuoteResult, SwapToken } from '@/core/services/intents-api'
import type { PortfolioReadModel } from '@/core/portfolio'
import type { Network } from '@/types'
import type { GasStationDepositTarget } from '@/store/gas-station-store'
import { resolveProtocolAssetIdForWalletAsset } from '@/popup/services/portfolio-token-swap-icon'
import { fetchQuote } from '@/services/swap/one-click-swap-quote'

// Temporary Gas Station deposit quote override for the private indexer.
const GAS_STATION_QUOTE_API_URL = 'https://privateindexer.refburrow.top'
const GAS_STATION_QUOTE_ACCESS_TOKEN =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJha18zMzE1NWM2ZmU0Yzc0ZWJjIiwiaWF0IjoxNzkwNjY5NDkxLCJqdGkiOiI1NDQwYjQ3ZGQxMjBlYzg1NTQ4OWZlMzMwMzYwOTdiMSJ9.GGGMPYKOia5znNnbWOYeJg8jf7B7CFklSVopxKslc6o'

/** Match routes by wallet asset identity, never by symbol or a token's display label. */
export function resolveGasStationDepositPair(input: {
  readonly assetId: string
  readonly network: Network
  readonly portfolio: PortfolioReadModel
  readonly catalog: readonly SwapToken[]
  readonly target: GasStationDepositTarget | null
}): { origin: SwapToken; destination: SwapToken; recipient: string } | null {
  if (input.network !== 'mainnet') return null
  if (
    input.assetId.startsWith(`${getZcashChainId('mainnet')}/`) ||
    input.assetId.startsWith(`${getBitcoinChainId('mainnet')}/`)
  )
    return null
  const walletAssets = input.portfolio.assets.filter(view => view.asset.id === input.assetId)
  if (walletAssets.length !== 1 || walletAssets[0].freshness !== 'fresh') return null
  const walletAsset = walletAssets[0]
  const target = input.target
  if (!target) return null

  const evmNetworks = getEvmNetworkConfigs('mainnet')
  const evmAssets = resolveIntentsEvmAssets(input.catalog, evmNetworks)
  const mappedId = resolveProtocolAssetIdForWalletAsset(walletAsset.asset.id)
  const matches = (token: SwapToken): boolean => {
    if (
      isDeprecatedIntentsToken(token) ||
      token.decimals !== walletAsset.metadata.decimals ||
      !Number.isInteger(token.decimals)
    )
      return false
    const direct = resolveIntentsWalletAsset(token, 'mainnet')
    if (direct) return direct.assetId === walletAsset.asset.id
    if (walletAsset.asset.kind === 'token') {
      return evmAssets.some(
        entry => entry.protocolAssetId === token.assetId && entry.assetId === walletAsset.asset.id
      )
    }
    if (walletAsset.asset.kind !== 'native' || walletAsset.asset.namespace !== 'slip44')
      return false
    // Bundled native assets (ZEC, BTC and EVM gas) have no contract address.
    if (token.assetId !== mappedId || token.contractAddress) return false
    const chainId = walletAsset.asset.chainId
    return chainId === getZcashChainId('mainnet')
      ? token.blockchain.toLowerCase() === 'zec'
      : chainId === getBitcoinChainId('mainnet')
        ? token.blockchain.toLowerCase() === 'btc'
        : resolveIntentsEvmChainId(token.blockchain, evmNetworks) === chainId
  }
  const origins = input.catalog.filter(matches)
  const destinations = input.catalog.filter(
    token =>
      token.assetId === target.protocolId &&
      token.blockchain.toLowerCase() === 'near' &&
      token.contractAddress === target.protocolId.slice('nep141:'.length) &&
      token.decimals === 6 &&
      !isDeprecatedIntentsToken(token)
  )
  if (origins.length !== 1 || destinations.length !== 1) return null
  return { origin: origins[0], destination: destinations[0], recipient: target.recipient }
}

/** Quote only the exact held asset and the advertised NEAR USDC deposit route. */
export async function fetchGasStationDepositQuote(input: {
  readonly assetId: string
  readonly network: Network
  readonly portfolio: PortfolioReadModel
  readonly catalog: readonly SwapToken[]
  readonly target: GasStationDepositTarget | null
  readonly amount: string // base units
  readonly refundTo: string
  readonly viewer: QuoteParams['viewer']
  readonly signal?: AbortSignal
}): Promise<QuoteResult> {
  const pair = resolveGasStationDepositPair(input)
  const asset = input.portfolio.assets.find(view => view.asset.id === input.assetId)
  if (
    !pair ||
    !asset ||
    !/^[1-9]\d*$/.test(input.amount) ||
    !/^\d+$/.test(asset.balance.availableRaw) ||
    new Big(input.amount).gt(asset.balance.availableRaw) ||
    !input.refundTo ||
    !input.viewer ||
    input.viewer.walletAddress.toLowerCase() !== input.refundTo.toLowerCase() ||
    !['evm', 'near', 'solana'].includes(input.viewer.chainFamily) ||
    input.signal?.aborted
  ) {
    throw new Error('Gas Station deposit quote is unavailable for this asset or amount')
  }
  return fetchQuote(
    {
      originAsset: pair.origin.assetId,
      destinationAsset: pair.destination.assetId,
      amount: input.amount,
      refundTo: input.refundTo,
      recipient: pair.recipient,
      viewer: input.viewer,
      validateQuoteRequest: true,
      signal: input.signal
    },
    {
      apiUrl: GAS_STATION_QUOTE_API_URL,
      accessToken: GAS_STATION_QUOTE_ACCESS_TOKEN
    }
  )
}
