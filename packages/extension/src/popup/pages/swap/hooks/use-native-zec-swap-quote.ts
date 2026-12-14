import { useEffect } from 'react'
import {
  cancelNativeZecNearIntentsSwap,
  prepareNativeZecNearIntentsSwap,
  type NativeZecNearIntentsSwapReview
} from '@/popup/pages/swap/client/native-zec-swap-client'
import { getRheaSwapQuoteFailure, retrySwapRead } from '@/popup/pages/swap/client/rhea'
import {
  getNativeZecSwapQuoteRefreshAt,
  resolveNativeZecSwapQuoteOutput
} from '@/popup/pages/swap/model/native-zec-quote'
import {
  publishSwapPageFields,
  readSwapPageRefs,
  readSwapPageState,
  setSwapPageState,
  useSwapPageStore
} from '@/popup/pages/swap/swap-page-store'
import { cancelPublicNativeQuote } from './use-rhea-swap-quote'

const QUOTE_DEBOUNCE_MS = 800

export function useNativeZecSwapQuote({
  setAmountOut,
  setDepositAddress,
  setQuoteError,
  setIsQuoting
}: {
  readonly setAmountOut: (amount: string) => void
  readonly setDepositAddress: (address: string) => void
  readonly setQuoteError: (message: string | null) => void
  readonly setIsQuoting: (quoting: boolean) => void
}) {
  const nativeNearIntentsQuote = useSwapPageStore(state => state.nativeNearIntentsQuote)
  const page = readSwapPageState()
  const request = page.nativeNearIntentsRequest
  const effectiveWalletId = page.effectiveWalletId
  const effectiveAccountId = page.effectiveAccountId
  const onExpire = page.handleNativeNearIntentsQuoteExpiry
  const outputDecimals = page.swap?.tokenOut?.decimals
  const active = Boolean(page.shieldNativeZecSwap && page.swap?.isZecSource)
  const expiryActive = active || page.nativeNearIntentsRoute
  const pauseExpiry = Boolean(page.isSending || page.viewStep === 'review')
  const { nativeNearIntentsSubmittingQuoteId: submittingQuoteId, quoteRequestSequence } =
    readSwapPageRefs()
  const setNativeNearIntentsQuote = (
    quote: { readonly key: string; readonly review: NativeZecNearIntentsSwapReview } | null
  ) => setSwapPageState({ nativeNearIntentsQuote: quote })
  const setQuoteRetryable = (quoteRetryable: boolean) => setSwapPageState({ quoteRetryable })
  const requestKey = request?.key ?? null
  useEffect(() => {
    // The public best-price quote is owned by the RHEA quote hook.
    if (!active) {
      if (readSwapPageState().swapQuoteProvider !== 'near-intents') setNativeNearIntentsQuote(null)
      return
    }
    cancelPublicNativeQuote()
    const sequence = ++quoteRequestSequence.current
    const request = useSwapPageStore.getState().nativeNearIntentsRequest
    setNativeNearIntentsQuote(null)
    setAmountOut('')
    setDepositAddress('')
    setQuoteError(null)
    setQuoteRetryable(false)
    if (!request) {
      setIsQuoting(false)
      return
    }
    setIsQuoting(true)
    let disposed = false
    let preparedQuoteId: string | null = null
    const isCurrent = () => !disposed && sequence === quoteRequestSequence.current
    const timer = window.setTimeout(() => {
      const input = { ...request.input, requestId: request.input.requestId ?? crypto.randomUUID() }
      void retrySwapRead(() => prepareNativeZecNearIntentsSwap(input), isCurrent)
        .then(review => {
          preparedQuoteId = review.quoteId
          if (!isCurrent()) {
            void cancelNativeZecNearIntentsSwap(review.quoteId).catch(() => {})
            return
          }
          const output = resolveNativeZecSwapQuoteOutput(review, input, outputDecimals)
          if (!output) {
            void cancelNativeZecNearIntentsSwap(review.quoteId).catch(() => {})
            setQuoteError('Swap quote changed. Try again.')
            setQuoteRetryable(true)
            return
          }
          setNativeNearIntentsQuote({ key: request.key, review })
          setAmountOut(output.amountOut)
          setDepositAddress(output.depositAddress)
        })
        .catch(error => {
          if (!isCurrent()) return
          const failure = getRheaSwapQuoteFailure(error)
          setQuoteError(failure.message)
          setQuoteRetryable(failure.retryable)
        })
        .finally(() => {
          if (isCurrent()) setIsQuoting(false)
        })
    }, QUOTE_DEBOUNCE_MS)
    return () => {
      disposed = true
      window.clearTimeout(timer)
      if (preparedQuoteId && submittingQuoteId.current !== preparedQuoteId)
        void cancelNativeZecNearIntentsSwap(preparedQuoteId).catch(() => {})
    }
  }, [
    active,
    requestKey,
    outputDecimals,
    quoteRequestSequence,
    setQuoteRetryable,
    setAmountOut,
    setDepositAddress,
    setQuoteError,
    setIsQuoting,
    effectiveWalletId,
    effectiveAccountId
  ])
  const nativeNearIntentsQuoteReady = Boolean(
    requestKey &&
    nativeNearIntentsQuote &&
    nativeNearIntentsQuote.key === requestKey &&
    getNativeZecSwapQuoteRefreshAt(nativeNearIntentsQuote.review) > Date.now()
  )
  useEffect(() => {
    if (
      !expiryActive ||
      !nativeNearIntentsQuote ||
      nativeNearIntentsQuote.key !== requestKey ||
      pauseExpiry ||
      !onExpire
    )
      return
    const remaining = getNativeZecSwapQuoteRefreshAt(nativeNearIntentsQuote.review) - Date.now()
    const timer = window.setTimeout(onExpire, Math.max(0, remaining))
    return () => window.clearTimeout(timer)
  }, [expiryActive, nativeNearIntentsQuote, requestKey, pauseExpiry, onExpire])

  publishSwapPageFields({ nativeNearIntentsQuoteReady }, ['nativeNearIntentsQuoteReady'])
}
