import type { EvmTransactionSummary } from '@/core/keyring/domain'
import { reviewedCombinedSwapGasLimit } from '@/core/transactions/rhea-swap/combined-swap-review'
import type { RheaSwapEvmTransactionPlan } from './model'

export interface CombinedSwapFeeLimit {
  readonly approvalFeeWei: bigint
  readonly swapFeeWei: bigint
  readonly maxFeePerGasWei: bigint
}

export function getCombinedSwapFeeLimit(
  transaction: RheaSwapEvmTransactionPlan['transaction'],
  approval: EvmTransactionSummary['fields'],
  availableWei: string
): CombinedSwapFeeLimit | null {
  if (transaction.value !== '0') return null
  const gasLimit = reviewedCombinedSwapGasLimit({})
  const maxFeePerGasWei = BigInt(approval.maxFeePerGasWei ?? approval.gasPriceWei ?? '0')
  if (maxFeePerGasWei === 0n) return null
  const approvalFeeWei = BigInt(approval.maximumFeeWei)
  const swapFeeWei = gasLimit * maxFeePerGasWei
  if (approvalFeeWei + swapFeeWei > BigInt(availableWei)) return null
  return { approvalFeeWei, swapFeeWei, maxFeePerGasWei }
}

export function canContinueCombinedSwap(
  summary: EvmTransactionSummary,
  limit: CombinedSwapFeeLimit,
  original: RheaSwapEvmTransactionPlan['transaction'],
  owner: string
): boolean {
  const fee = summary.fields
  return (
    summary.chainId === `eip155:${original.chainId}` &&
    fee.from.toLowerCase() === owner.toLowerCase() &&
    fee.to?.toLowerCase() === original.to.toLowerCase() &&
    fee.calldata.encoding === 'hex' &&
    fee.calldata.value.toLowerCase() === original.data.toLowerCase() &&
    fee.valueWei === original.value &&
    BigInt(fee.maximumFeeWei) <= limit.swapFeeWei &&
    BigInt(fee.maxFeePerGasWei ?? fee.gasPriceWei ?? '0') <= limit.maxFeePerGasWei
  )
}
