import assert from 'node:assert/strict'
import { it } from 'node:test'
import { getShieldConfirmFailureMessage } from '../../../src/popup/services/ledger-confirm-error.ts'
import { NO_SWAP_ROUTE_NOTICE } from '../../../src/popup/services/swap-quote-error-message.ts'

it('keeps Ledger confirm failures instead of a missing swap route', () => {
  assert.equal(
    getShieldConfirmFailureMessage(new Error('Ledger request expired. Review this action again.')),
    'Ledger request expired. Review this action again.'
  )
  assert.equal(
    getShieldConfirmFailureMessage(new Error('Ledger signing was cancelled')),
    'Ledger signing was cancelled. Review this action again.'
  )
  assert.equal(
    getShieldConfirmFailureMessage(new Error('Ledger request was cancelled')),
    'Ledger signing was cancelled. Review this action again.'
  )
  assert.equal(
    getShieldConfirmFailureMessage(new Error('Ledger signing could not start')),
    'Ledger signing could not start'
  )
  assert.equal(
    getShieldConfirmFailureMessage(new Error('unknown upstream error')),
    NO_SWAP_ROUTE_NOTICE
  )
})
