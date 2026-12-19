import Big from '@/lib/big'
import { formatBaseUnitDecimalAmount } from '@/lib/number-format'
import type { PortfolioReadModel } from '@/core/portfolio'

export interface DepositAsset {
  readonly key: string
  readonly chainId: string
  readonly chainName: string
  readonly assetId: string
  readonly symbol: string
  readonly iconUrl?: string
  readonly decimals: number
  readonly available: string
}

/** The picker lists wallet-held assets, independently of Gas Station deposit availability. */
export function listDepositAssets(portfolio: PortfolioReadModel | null): DepositAsset[] {
  if (!portfolio) return []
  return portfolio.assets.map(view => ({
    key: view.asset.id,
    assetId: view.asset.id,
    chainId: view.asset.chainId,
    chainName:
      portfolio.chains.find(item => item.chain.id === view.asset.chainId)?.chain.displayName ??
      view.asset.chainId,
    symbol: view.metadata.symbol,
    iconUrl: view.metadata.iconUrl,
    decimals: view.metadata.decimals,
    available: formatBaseUnitDecimalAmount(view.balance.availableRaw, view.metadata.decimals)
  }))
}

export function usdToToken(usd: string, price: string | null, decimals = 8): string | null {
  if (!/^(?:0|[1-9]\d*)(?:\.\d{0,2})?$/.test(usd) || !price) return null
  try {
    const unitPrice = new Big(price)
    if (unitPrice.lte(0)) return null
    return new Big(usd).div(unitPrice).round(Math.min(decimals, 12), Big.roundDown).toFixed()
  } catch {
    return null
  }
}
