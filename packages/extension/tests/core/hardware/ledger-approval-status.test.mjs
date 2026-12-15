import assert from 'node:assert/strict'
import { it } from 'node:test'
import {
  classifyLedgerSignFailure,
  initialLedgerApprovalState,
  ledgerApprovalView,
  reduceLedgerApproval
} from '../../../src/popup/services/ledger-approval-status.ts'

const calldata = { schema: 'evm.transaction.v1', fields: { data: '0xa9059cbb000000000000' } }

function view(state, label = 'Confirm') {
  return ledgerApprovalView(state, label)
}

it('opens connect from a disconnected press, then locked only after the plug transition', () => {
  let state = initialLedgerApprovalState()
  assert.equal(view(state).label, 'Connect Ledger')
  assert.equal(view(state).sheet, null)

  state = reduceLedgerApproval(state, { type: 'press' })
  assert.equal(view(state).sheet, 'connect')
  assert.equal(view(state).label, 'Connect Ledger')

  state = reduceLedgerApproval(state, { type: 'hid-connect' })
  assert.equal(view(state).sheet, null)

  state = reduceLedgerApproval(state, {
    type: 'read',
    cause: 'post-plug',
    read: { status: 'locked' }
  })
  assert.equal(view(state).sheet, 'locked')
  assert.equal(view(state).label, 'Connect Ledger')

  state = reduceLedgerApproval(state, {
    type: 'read',
    cause: 'poll',
    read: { status: 'ready' },
    summary: calldata
  })
  assert.equal(view(state).sheet, 'locked')

  state = reduceLedgerApproval(state, {
    type: 'read',
    cause: 'retry',
    read: { status: 'ready' }
  })
  assert.equal(view(state, 'Sign message').sheet, null)
  assert.equal(view(state, 'Sign message').label, 'Sign message')
  assert.equal(view(state, 'Sign message').loading, false)
})

it('keeps a locked or wrong-app read on Connect Ledger until the press', () => {
  let state = reduceLedgerApproval(initialLedgerApprovalState(), {
    type: 'read',
    cause: 'mount',
    read: { status: 'locked' }
  })
  assert.equal(view(state).sheet, null)
  assert.equal(view(state).label, 'Connect Ledger')
  state = reduceLedgerApproval(state, { type: 'press' })
  assert.equal(view(state).sheet, 'locked')

  state = reduceLedgerApproval(initialLedgerApprovalState(), {
    type: 'read',
    cause: 'mount',
    read: { status: 'wrong-app', expectedApp: 'Ethereum' }
  })
  assert.equal(view(state).sheet, null)
  assert.equal(view(state).primary, 'connect')
  state = reduceLedgerApproval(state, { type: 'press' })
  assert.equal(view(state).sheet, 'blocked')
  assert.equal(view(state).block?.kind, 'wrong-app')
})

it('uses the review label when ready and keeps it while signing', () => {
  let state = reduceLedgerApproval(initialLedgerApprovalState(), {
    type: 'read',
    cause: 'mount',
    read: { status: 'ready' }
  })
  assert.equal(view(state, 'Sign authorization').label, 'Sign authorization')
  assert.equal(view(state, 'Sign authorization').loading, false)
  assert.equal(view(state, 'Sign authorization').sheet, null)

  state = reduceLedgerApproval(state, { type: 'press' })
  state = reduceLedgerApproval(state, {
    type: 'read',
    cause: 'confirm',
    read: { status: 'ready' }
  })
  const signing = view(state, 'Confirm anyway')
  assert.equal(signing.signing, true)
  assert.equal(signing.loading, true)
  assert.equal(signing.label, 'Confirm anyway')
  assert.equal(signing.primary, 'confirm')
})

it('classifies blind signing, invalid data, and a reviewed device rejection', () => {
  let state = reduceLedgerApproval(initialLedgerApprovalState(), {
    type: 'read',
    cause: 'mount',
    read: { status: 'ready' }
  })
  state = reduceLedgerApproval(state, { type: 'press' })
  state = reduceLedgerApproval(state, {
    type: 'read',
    cause: 'confirm',
    read: { status: 'ready' }
  })

  const blind = classifyLedgerSignFailure({
    statusWord: 0x6a80,
    reviewedPayload: false,
    blindSigningBit: 0,
    expectedApp: 'Ethereum',
    summary: calldata
  })
  assert.equal(blind.kind, 'blind-signing-off')
  const blindState = reduceLedgerApproval(state, { type: 'sign', outcome: blind, summary: calldata })
  assert.equal(view(blindState).sheet, 'blind-signing')
  assert.equal(view(blindState).loading, false)

  for (const blindSigningBit of [1, 'failed']) {
    const invalid = classifyLedgerSignFailure({
      statusWord: 0x6a80,
      reviewedPayload: false,
      blindSigningBit,
      expectedApp: 'Ethereum',
      summary: calldata
    })
    assert.equal(invalid.kind, 'invalid-data')
    const invalidState = reduceLedgerApproval(state, { type: 'sign', outcome: invalid })
    assert.equal(view(invalidState).sheet, 'blocked')
    assert.equal(view(invalidState).block?.kind, 'invalid-data')
    assert.notEqual(view(invalidState).sheet, 'blind-signing')
  }

  const rejected = classifyLedgerSignFailure({
    statusWord: 0x6985,
    reviewedPayload: true,
    expectedApp: 'Ethereum',
    summary: calldata
  })
  assert.equal(rejected.kind, 'rejected-on-device')
  const restored = reduceLedgerApproval(state, { type: 'sign', outcome: rejected, summary: calldata })
  assert.equal(view(restored, 'Confirm').sheet, null)
  assert.equal(view(restored, 'Confirm').label, 'Confirm')
  assert.equal(view(restored, 'Confirm').loading, false)
  assert.equal(view(restored, 'Confirm').signing, false)
})

it('does not select a sheet from calldata on a signing summary', () => {
  const state = reduceLedgerApproval(initialLedgerApprovalState(), {
    type: 'read',
    cause: 'mount',
    read: { status: 'ready' },
    summary: calldata
  })
  assert.equal(view(state).sheet, null)
  assert.equal(view(state).label, 'Confirm')
  assert.equal(view(state).primary, 'confirm')
})
