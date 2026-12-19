import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseFourMemeParams, readFourMemeQuery } from '../../../src/background/four-meme/params.ts'
import { isFourMemeOrigin } from '../../../src/background/four-meme/origin.ts'
import { fourMemeGasIdempotencyKey } from '../../../src/background/four-meme/gas-key.ts'
import { fourMemeBuildDigest } from '../../../src/background/four-meme/digest.ts'
import { ShieldProviderError } from '../../../src/core/dapp/shield-provider.ts'

const fourMeme = {
  chain: 56,
  token: {
    chainId: 56,
    assetId: 'eip155:56/erc20:0x1ba42e5193dfa8b03d15dd1b86a3113bbbef8eeb'
  },
  referenceId: 'order-1'
}

test('four.meme params normalize chain and token', () => {
  const parsed = parseFourMemeParams(fourMeme)
  assert.equal(parsed.chain, 'eip155:56')
  assert.equal(parsed.token.assetId, 'eip155:56/erc20:0x1ba42e5193dfa8b03d15dd1b86a3113bbbef8eeb')
  assert.equal(parsed.referenceId, 'order-1')
})

test('four.meme queries reject mixed scopes and unregistered origins', () => {
  assert.equal(isFourMemeOrigin('https://four.meme'), true)
  assert.equal(isFourMemeOrigin('https://shop.example'), false)
  assert.throws(
    () => readFourMemeQuery('shield_getReceivingAddress', { fourMeme, unshield: fourMeme }),
    error => error instanceof ShieldProviderError
  )
  assert.equal(
    readFourMemeQuery('shield_getShieldStatus', { unshield: fourMeme }).direction,
    'unshield'
  )
})

test('Gas Station idempotency keys stay within 64 characters', async () => {
  const shield = await fourMemeGasIdempotencyKey('shield', 'x'.repeat(128))
  const unshield = await fourMemeGasIdempotencyKey('unshield', 'x'.repeat(128))
  assert.equal(shield.startsWith('fm:'), true)
  assert.equal(unshield.startsWith('fu:'), true)
  assert.equal(shield.length <= 64, true)
  assert.equal(unshield.length <= 64, true)
  assert.equal(shield === unshield, false)
})

test('build digest changes when the locked amount changes', () => {
  const base = {
    quoteId: 'quote-1',
    direction: 'shield',
    referenceId: 'order-1',
    amount: '0.10'
  }
  assert.equal(fourMemeBuildDigest(base) === fourMemeBuildDigest({ ...base, amount: '0.11' }), false)
})
