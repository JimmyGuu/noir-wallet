import type {
  NativeZecIntentsSwapReview,
  PrepareNativeZecIntentsSwapInput
} from '@/core/transactions/native-zec-intents-swap'
import { formatBaseUnitDecimalAmount } from '@/lib/number-format'

const QUOTE_EXPIRY_BUFFER_MS = 5_000

export function getNativeZecSwapQuoteRefreshAt(review: NativeZecIntentsSwapReview): number {
  return review.expiresAt - QUOTE_EXPIRY_BUFFER_MS
}

export function resolveNativeZecSwapQuoteOutput(
  review: NativeZecIntentsSwapReview,
  input: PrepareNativeZecIntentsSwapInput,
  outputDecimals: number | undefined
): { amountOut: string; depositAddress: string } | null {
  if (
    outputDecimals === undefined ||
    review.destination.assetId !== input.destination.assetId ||
    review.destination.protocolAssetId !== input.destination.protocolAssetId ||
    review.quoteBinding.recipientType !== input.recipientType ||
    review.quoteBinding.fundingSource !== input.fundingSource ||
    review.quoteBinding.sourceAddress !== input.sourceAddress ||
    review.sourceAddress !== input.sourceAddress ||
    review.refundAddress !== input.refundAddress
  ) {
    return null
  }
  return {
    amountOut: formatBaseUnitDecimalAmount(review.expectedOutputRaw, outputDecimals),
    depositAddress: review.depositAddress
  }
}
