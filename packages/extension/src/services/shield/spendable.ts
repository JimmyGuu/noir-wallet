import type { PortfolioAssetView } from '@/core/portfolio'
import { selectDomainBalanceRaw } from '@/core/portfolio/domain-balance-policy'

export function shieldSpendableRaw(
  asset: PortfolioAssetView,
  nativeZec: boolean,
  includeBonsai = false
): string | null {
  const publicRaw = selectDomainBalanceRaw(asset, 'public')
  const spendable = nativeZec ? asset.balance.shieldableRaw : asset.balance.availableRaw
  if (publicRaw == null || spendable == null) return null
  const confirmed =
    nativeZec && includeBonsai
      ? BigInt(asset.balance.bonsaiRaw ?? '0') - BigInt(asset.balance.bonsaiPendingRaw ?? '0')
      : 0n
  const available = BigInt(spendable) + confirmed
  return available < BigInt(publicRaw) ? available.toString() : publicRaw
}
