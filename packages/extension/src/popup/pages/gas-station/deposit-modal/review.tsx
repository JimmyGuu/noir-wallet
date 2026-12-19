import { useEffect, useState } from 'react'
import type { QuoteResult } from '@/core/services/intents-api'
import { formatBaseUnitDecimalAmount } from '@/lib/number-format'
import { getPreparedSwapNetworkFee } from '@/popup/services/swap-page-model'
import type { PreparedQuoteDepositTransfer } from '@/popup/services/quote-deposit-transfer-client'

type DepositTransfer = Extract<PreparedQuoteDepositTransfer, { family: 'evm' | 'near' | 'solana' }>
type DepositQuote = NonNullable<NonNullable<QuoteResult['quoteSuccessResult']>['quote']>

export interface GasStationDepositReviewProps {
  /** The quote and transfer must have been prepared for this exact deposit request. */
  prepared: DepositTransfer
  quote: DepositQuote
  /** Service-bound NEAR USDC account credited after the swap. */
  recipient: string
  onConfirm: () => void
  onCancel: () => void
  busy?: boolean
  error?: string | null
}

export function GasStationDepositReview({
  prepared,
  quote,
  recipient,
  onConfirm,
  onCancel,
  busy = false,
  error
}: GasStationDepositReviewProps) {
  const [now, setNow] = useState(Date.now())
  const intent = prepared.review.graph.root.intent
  const binding = intent?.protocol
  const source = prepared.source.asset.metadata
  const fee = getPreparedSwapNetworkFee(prepared)
  const deadline = Date.parse(quote.deadline)
  const expiresAt = Math.min(
    deadline,
    prepared.review.review.expiresAt,
    binding?.provider === 'near-intents' ? binding.expiresAt : Infinity
  )

  useEffect(() => {
    setNow(Date.now())
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return
    const timer = window.setTimeout(() => setNow(Date.now()), expiresAt - Date.now() + 1)
    return () => window.clearTimeout(timer)
  }, [expiresAt])

  const amountRaw = intent?.primaryAmount?.amountRaw
  const destination = intent?.recipient?.address
  const quoteAmountsValid =
    /^\d+$/.test(quote.amountOut) &&
    /^\d+$/.test(quote.minAmountOut) &&
    BigInt(quote.minAmountOut) <= BigInt(quote.amountOut)
  const valid =
    !!amountRaw &&
    amountRaw === quote.amountIn &&
    intent?.primaryAmount?.assetId === prepared.source.asset.asset.id &&
    intent?.recipient?.chainId === prepared.source.chain.chain.id &&
    !!destination &&
    destination === quote.depositAddress &&
    binding?.provider === 'near-intents' &&
    binding.kind === 'swap' &&
    binding.depositAddress === quote.depositAddress &&
    binding.origin.assetId === prepared.source.asset.asset.id &&
    binding.refundAddress === prepared.source.refundAddress &&
    binding.destination.recipient === recipient &&
    binding.destination.expectedAmountRaw === quote.amountOut &&
    binding.destination.minimumAmountRaw === quote.minAmountOut &&
    !!recipient &&
    !!fee &&
    intent?.feeLimit?.assetId === prepared.source.networkFeeAsset.asset.id &&
    Number.isFinite(expiresAt) &&
    expiresAt > now &&
    quoteAmountsValid
  const sourceAmount = amountRaw ? formatBaseUnitDecimalAmount(amountRaw, source.decimals) : '—'
  // The deposit route resolves specifically to NEAR USDC (six decimal places).
  const expected = /^\d+$/.test(quote.amountOut)
    ? formatBaseUnitDecimalAmount(quote.amountOut, 6)
    : '—'
  const minimum = /^\d+$/.test(quote.minAmountOut)
    ? formatBaseUnitDecimalAmount(quote.minAmountOut, 6)
    : '—'

  return (
    <section aria-label="Review gas deposit" className="space-y-4 text-white">
      <dl className="space-y-3 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-[#A7A9AF]">Send</dt>
          <dd className="text-right">
            {sourceAmount} {source.symbol}
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-[#A7A9AF]">
            {prepared.family === 'evm' ? 'Max network fee' : 'Network fee'}
          </dt>
          <dd className="text-right">{fee ? `${fee.amount} ${fee.symbol}` : '—'}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="shrink-0 text-[#A7A9AF]">Deposit address</dt>
          <dd className="min-w-0 break-all text-right">{destination ?? '—'}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-[#A7A9AF]">Expected</dt>
          <dd className="text-right">{expected} USDC</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-[#A7A9AF]">Minimum</dt>
          <dd className="text-right">{minimum} USDC</dd>
        </div>
      </dl>
      {!valid && (
        <p role="alert" className="text-sm text-[#FFB5B5]">
          Quote or transfer is no longer valid. Get a new quote.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-[#FFB5B5]">
          {error}
        </p>
      )}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="flex-1 rounded-lg border border-white/20 p-3 disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy || !valid}
          className="flex-1 rounded-lg bg-[#00D18A] p-3 font-semibold text-black disabled:opacity-50"
        >
          {busy ? 'Submitting…' : 'Confirm'}
        </button>
      </div>
    </section>
  )
}
