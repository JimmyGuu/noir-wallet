import assert from 'node:assert/strict'
import { test } from 'node:test'
import { english } from '@/i18n/translator'
import { NearWalletClientError } from '@/popup/services/near-wallet-client'
import { describeNearSendPrepareError } from '@/popup/services/near-send-validation'

test('a missing full-access key offers key management', () => {
  assert.deepEqual(
    describeNearSendPrepareError(
      new NearWalletClientError(
        'access-key-unavailable',
        'The active Account has no usable full-access NEAR key'
      ),
      'NEAR'
    ),
    { kind: 'catalog', messageKey: 'nearAddFullAccessKey', manageKeys: true }
  )
})

test('an unavailable NEAR account has no key link', () => {
  assert.deepEqual(
    describeNearSendPrepareError(
      new NearWalletClientError(
        'account-unavailable',
        'The active Account has no usable NEAR account'
      ),
      'NEAR'
    ),
    { kind: 'catalog', messageKey: 'nearAccountUnavailable', manageKeys: false }
  )
})

test('a network failure stays a literal sentence', () => {
  const notice = describeNearSendPrepareError(
    new NearWalletClientError('network-unavailable', 'The NEAR network is unavailable'),
    'NEAR'
  )
  assert.deepEqual(notice, {
    kind: 'literal',
    message: 'NEAR is unavailable. Check your connection and try again.'
  })
  assert.equal(notice.kind === 'literal' && notice.message.includes('Manage keys'), false)
})

test('send copy names the key, the account, and the key list', () => {
  assert.equal(
    english('send.nearAddFullAccessKey'),
    'Add a full-access key on this device before sending from this account.'
  )
  assert.equal(
    english('send.nearAccountUnavailable'),
    "This NEAR account isn't available for sending."
  )
  assert.equal(english('send.manageKeys'), 'Manage keys')
})
