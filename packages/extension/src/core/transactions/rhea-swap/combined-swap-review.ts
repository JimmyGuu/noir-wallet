import type { EvmTransactionSummary } from '@/core/keyring/domain'
import type { RheaSwapTransactionBinding } from '@/core/transactions/domain/protocol'
import type { RheaSwapEvmTransactionPlan, RheaSwapQuoteView } from './rhea-swap-model'
import type { SwapBuild } from '@/services/clients/near-intents/private/viewer'
import { getRheaSwapQuoteDeadline } from './rhea-swap-quote-validity'

export interface CombinedSwapFeeLimit {
  readonly approvalFeeWei: bigint
  readonly swapFeeWei: bigint
  readonly maxFeePerGasWei: bigint
}

// The review screen reserves this before the post-approval swap gas is known.
const UNESTIMATED_COMBINED_SWAP_GAS = 500_000n

function positiveRaw(value: string | undefined): bigint | null {
  if (value === undefined || !/^[1-9]\d*$/.test(value)) return null
  const amount = BigInt(value)
  return amount > 0n ? amount : null
}

export function reviewedCombinedSwapGasLimit(plan: {
  readonly gasLimit?: string
  readonly walletGasLimit?: string
}): bigint {
  return (
    positiveRaw(plan.gasLimit) ?? positiveRaw(plan.walletGasLimit) ?? UNESTIMATED_COMBINED_SWAP_GAS
  )
}

export function getCombinedApprovalReviewIssue({
  binding,
  quote,
  build,
  plan,
  summary
}: {
  binding: RheaSwapTransactionBinding
  quote: RheaSwapQuoteView
  build: SwapBuild
  plan: RheaSwapEvmTransactionPlan
  summary: EvmTransactionSummary
}): 'quote-expired-or-changed' | 'swap-plan-changed' | 'approval-plan-changed' | null {
  if (
    plan.executionId !== binding.executionId ||
    getRheaSwapQuoteDeadline(quote) !== binding.expiresAt
  )
    return 'quote-expired-or-changed'
  if (
    binding.originAmountRaw !== build.amountIn ||
    build.minAmountOut !== binding.destination.minimumAmountRaw ||
    build.estimatedOut !== binding.destination.expectedAmountRaw ||
    plan.transaction.to.toLowerCase() !== binding.sourceTarget.toLowerCase()
  )
    return 'swap-plan-changed'
  const expected = plan.approval?.transaction
  if (
    !expected ||
    binding.origin.chainId !== summary.chainId ||
    summary.fields.maximumFeeWei === '0' ||
    !matchesReviewedEvmCall(summary, expected, binding.sender)
  )
    return 'approval-plan-changed'
  return null
}

export function assessCombinedSwapFee(
  { transaction }: Pick<RheaSwapEvmTransactionPlan, 'transaction'>,
  approval: EvmTransactionSummary['fields'],
  availableWei: string
):
  | { kind: 'combined'; limit: CombinedSwapFeeLimit }
  | { kind: 'separate'; reason: 'swap-gas-unavailable' | 'native-value-required' }
  | { kind: 'blocked'; reason: 'insufficient-funds' | 'approval-fee-unavailable' } {
  const maxFeePerGasWei = BigInt(approval.maxFeePerGasWei ?? approval.gasPriceWei ?? '0')
  const approvalFeeWei = BigInt(approval.maximumFeeWei)
  if (maxFeePerGasWei <= 0n || approvalFeeWei <= 0n) {
    return { kind: 'blocked', reason: 'approval-fee-unavailable' }
  }
  const available = BigInt(availableWei)
  if (approvalFeeWei + BigInt(transaction.value) > available) {
    return { kind: 'blocked', reason: 'insufficient-funds' }
  }
  if (transaction.value !== '0') return { kind: 'separate', reason: 'native-value-required' }
  const gasLimit = BigInt(transaction.gasLimit ?? '0')
  if (gasLimit <= 0n) return { kind: 'separate', reason: 'swap-gas-unavailable' }
  const swapFeeWei = gasLimit * maxFeePerGasWei
  if (approvalFeeWei + swapFeeWei > available) {
    return { kind: 'blocked', reason: 'insufficient-funds' }
  }
  return { kind: 'combined', limit: { approvalFeeWei, swapFeeWei, maxFeePerGasWei } }
}

export function getReviewedCombinedSwapFeeLimit(
  plan: RheaSwapEvmTransactionPlan & { readonly walletGasLimit?: string },
  approval: EvmTransactionSummary['fields'],
  budgetWei: string
): CombinedSwapFeeLimit | null {
  const fee = assessCombinedSwapFee(
    {
      transaction: {
        ...plan.transaction,
        gasLimit: reviewedCombinedSwapGasLimit({
          gasLimit: plan.transaction.gasLimit,
          walletGasLimit: plan.walletGasLimit
        }).toString()
      }
    },
    approval,
    budgetWei
  )
  if (fee.kind !== 'combined') return null
  const { limit } = fee
  return limit.approvalFeeWei + limit.swapFeeWei === BigInt(budgetWei) ? limit : null
}

function matchesReviewedEvmCall(
  summary: EvmTransactionSummary,
  original: RheaSwapEvmTransactionPlan['transaction'],
  owner: string
): boolean {
  const fields = summary.fields
  return (
    summary.chainId === `eip155:${original.chainId}` &&
    fields.from.toLowerCase() === owner.toLowerCase() &&
    fields.to?.toLowerCase() === original.to.toLowerCase() &&
    fields.calldata.encoding === 'hex' &&
    fields.calldata.value.toLowerCase() === original.data.toLowerCase() &&
    fields.valueWei === original.value
  )
}

export function getCombinedSwapReviewIssue(
  summary: EvmTransactionSummary,
  limit: Pick<CombinedSwapFeeLimit, 'swapFeeWei' | 'maxFeePerGasWei'>,
  original: RheaSwapEvmTransactionPlan['transaction'],
  owner: string
): 'transaction-changed' | 'fee-cap-exceeded' | null {
  if (!matchesReviewedEvmCall(summary, original, owner)) return 'transaction-changed'
  const fields = summary.fields
  if (
    BigInt(fields.maximumFeeWei) > limit.swapFeeWei ||
    BigInt(fields.maxFeePerGasWei ?? fields.gasPriceWei ?? '0') > limit.maxFeePerGasWei
  )
    return 'fee-cap-exceeded'
  return null
}
