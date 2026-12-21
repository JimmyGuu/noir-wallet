import { ledgerUserErrorMessage } from '@/lib/ledger/user-error'
import { getSwapQuoteFailureMessage } from '@/popup/services/swap-quote-error-message'

const LEDGER_REQUEST_EXPIRED = 'Ledger request expired. Review this action again.'
const LEDGER_SIGNING_CANCELLED = 'Ledger signing was cancelled'
const LEDGER_REQUEST_CANCELLED = 'Ledger request was cancelled'
const LEDGER_SIGNING_CANCELLED_REVIEW = 'Ledger signing was cancelled. Review this action again.'
const LEDGER_SIGNING_COULD_NOT_START = 'Ledger signing could not start'

export function getShieldConfirmFailureMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  if (message === LEDGER_REQUEST_EXPIRED) return LEDGER_REQUEST_EXPIRED
  if (
    message === LEDGER_SIGNING_CANCELLED ||
    message === LEDGER_REQUEST_CANCELLED ||
    message === LEDGER_SIGNING_CANCELLED_REVIEW
  ) {
    return LEDGER_SIGNING_CANCELLED_REVIEW
  }
  if (message === LEDGER_SIGNING_COULD_NOT_START) return LEDGER_SIGNING_COULD_NOT_START
  return ledgerUserErrorMessage(error) ?? getSwapQuoteFailureMessage(error)
}
