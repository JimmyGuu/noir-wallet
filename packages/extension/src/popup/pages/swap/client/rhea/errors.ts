import { EVM_MINIMUM_RETURN_NOTICE } from '@/core/chains/evm/runtime-contract'
import { classifyError, isRpcEndpointError } from '@/lib/errors'
import {
  getRheaSwapMinimumAmountMessage,
  NO_SWAP_ROUTE_NOTICE
} from '@/services/clients/crosschain/error'
import {
  getSwapQuoteFailureMessage,
  isSwapQuotePriceMoved,
  isSwapQuoteTimeout,
  isSwapRouteUnavailable,
  readSwapErrorReason,
  SWAP_QUOTE_DISPLAY_ERROR
} from '@/services/swap/providers/rhea/quote-errors'

export class RheaSwapClientError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RheaSwapClientError'
  }
}

function isEvmNetworkUnavailable(error: unknown): boolean {
  if (!(error instanceof Error) || error.name !== 'EvmWalletClientError' || !('code' in error)) {
    return false
  }
  return (error as { code?: unknown }).code === 'network-unavailable'
}

const TEMPORARY_SWAP_RUNTIME_ERRORS = new Set([
  'Could not establish connection. Receiving end does not exist.',
  'The message port closed before a response was received.',
  'A listener indicated an asynchronous response by returning true, but the message channel closed before a response was received',
  'Intents Swap is unavailable',
  'Confidential service is temporarily unavailable'
])

function isInvalidSwapResponse(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message === 'Invalid EVM runtime result' ||
      error.message === 'RHEA Swap returned an invalid response' ||
      error.message === 'Intents Swap response is invalid' ||
      ('code' in error && error.code === 'invalid-response'))
  )
}

function isMinimumReturnFailure(error: unknown): boolean {
  return (
    error instanceof Error &&
    (('code' in error && error.code === 'minimum-return-not-met') ||
      error.message === EVM_MINIMUM_RETURN_NOTICE)
  )
}

export function isRetryableSwapRead(error: unknown): boolean {
  if (isInvalidSwapResponse(error)) return true
  if (isEvmNetworkUnavailable(error)) return true
  if (error instanceof Error && TEMPORARY_SWAP_RUNTIME_ERRORS.has(error.message)) return true
  return isSwapQuoteTimeout(error) || (!isSwapRouteUnavailable(error) && isRpcEndpointError(error))
}

export async function retrySwapRead<T>(
  read: () => Promise<T>,
  isCurrent: () => boolean,
  shouldRetry = isRetryableSwapRead
): Promise<T> {
  try {
    return await read()
  } catch (error) {
    if (!isCurrent() || !shouldRetry(error)) throw error
    await new Promise<void>(resolve => setTimeout(resolve, 300))
    if (!isCurrent()) throw error
    return read()
  }
}

export function getSwapSubmissionErrorMessage(error: unknown): string {
  return isRetryableSwapRead(error)
    ? 'Check Activity for the latest transaction status.'
    : classifyError(error).userMessage
}

export function getSwapPrepareRequoteMessage(stage: string, error: unknown): string | null {
  if (
    (stage === 'evm-prepare-contract-call' || stage === 'evm-estimate-swap-gas-after-approval') &&
    isMinimumReturnFailure(error)
  ) {
    return EVM_MINIMUM_RETURN_NOTICE
  }
  if (stage !== 'rhea-prepare') return null
  if (isSwapQuotePriceMoved(error)) return getRheaSwapErrorMessage(error)
  return error instanceof Error && /quote.{0,32}expir|expir.{0,32}quote/i.test(error.message)
    ? 'Swap quote expired. Refresh it and try again.'
    : null
}

export function getRheaSwapErrorMessage(error: unknown): string {
  if (isMinimumReturnFailure(error)) return EVM_MINIMUM_RETURN_NOTICE
  if (isInvalidSwapResponse(error)) return NO_SWAP_ROUTE_NOTICE
  if (isEvmNetworkUnavailable(error)) {
    return 'Could not reach the source network. Please try again shortly.'
  }
  if (isSwapQuotePriceMoved(error))
    return getSwapQuoteFailureMessage(error) ?? classifyError(error).userMessage
  const raw = error instanceof Error ? error.message : ''
  const minimum = getRheaSwapMinimumAmountMessage(raw)
  if (minimum) return minimum
  if (/quote expired/i.test(raw)) return 'Quote expired.'
  if (!(error instanceof RheaSwapClientError)) return classifyError(error).userMessage
  if (error.message === 'RHEA Swap quote does not match its request') {
    return 'Swap quote details could not be verified. Get a new quote.'
  }
  if (error.message === 'RHEA Swap build does not match its quote') {
    return 'The swap details changed. Get a new quote.'
  }
  return (
    getSwapQuoteFailureMessage(error) ??
    classifyError(new Error(readSwapErrorReason(error.message))).userMessage
  )
}

export function getRheaSwapQuoteFailure(error: unknown): {
  message: string
  retryable: boolean
} {
  if (
    isInvalidSwapResponse(error) ||
    (error instanceof Error && TEMPORARY_SWAP_RUNTIME_ERRORS.has(error.message))
  ) {
    return { message: NO_SWAP_ROUTE_NOTICE, retryable: true }
  }
  const specific = getSwapQuoteFailureMessage(error)
  if (isSwapQuoteTimeout(error) || (!specific && isRpcEndpointError(error))) {
    return { message: SWAP_QUOTE_DISPLAY_ERROR, retryable: true }
  }
  const message = getRheaSwapErrorMessage(error)
  return {
    message,
    retryable:
      message === 'Quote expired.' ||
      message === 'Request timed out.' ||
      specific === 'Quote unavailable. Please try again.' ||
      (message === NO_SWAP_ROUTE_NOTICE &&
        !isSwapRouteUnavailable(error) &&
        (isRetryableSwapRead(error) || classifyError(error).retryable)) ||
      (!specific && classifyError(error).retryable)
  }
}
