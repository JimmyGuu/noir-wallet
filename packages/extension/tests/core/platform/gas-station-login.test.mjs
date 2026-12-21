import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { HDKey } from '@scure/bip32'
import { secp256k1 } from '@noble/curves/secp256k1'
import { sha256 } from '@noble/hashes/sha256'
import {
  signNoirIdentityMessage,
  gasStationWithdrawalMessage,
  noirIdentityMessage
} from '../../../src/core/worker/noir-identity-signing.ts'

const seed = Uint8Array.from({ length: 64 }, (_, index) => index + 1)

test('Noir identity signer binds fixed message bytes to index zero key', () => {
  const key = HDKey.fromMasterSeed(seed).derive("m/44'/133'/0'/0/0")
  const expected = secp256k1.ProjectivePoint.fromHex(key.publicKey).toHex(false)
  const message = gasStationWithdrawalMessage({
    time: 123,
    idempotency_key: 'uuid',
    chain: 'eth',
    token: 'USDC',
    amount: '10.50',
    recipient: '0x' + 'ab'.repeat(20)
  })
  assert.equal(
    message,
    'withdraw Noir,time:123,key:uuid,chain:eth,token:USDC,amount:10.50,to:0x' + 'ab'.repeat(20)
  )
  const signature = Buffer.from(
    signNoirIdentityMessage(seed, expected, message).signature,
    'base64'
  )
  assert.equal(signature.length, 64)
  assert.equal(secp256k1.Signature.fromCompact(signature).hasHighS(), false)
  assert.equal(
    secp256k1.verify(signature, sha256(new TextEncoder().encode(message)), key.publicKey),
    true
  )
  assert.equal(
    secp256k1.verify(
      signature,
      sha256(new TextEncoder().encode(message.replace('10.50', '10.5'))),
      key.publicKey
    ),
    false
  )
})

test('Noir identity intent restricts signing to fixed protocol messages', () => {
  const time = Date.now()
  assert.equal(noirIdentityMessage({ kind: 'login', time }), `login Noir,time:${time}`)
  const intent = {
    kind: 'withdrawal',
    time,
    idempotency_key: 'test-1',
    chain: 'eth',
    token: 'USDC',
    amount: '10.50',
    recipient: '0x' + 'ab'.repeat(20)
  }
  assert.equal(
    noirIdentityMessage({ kind: 'binding', time, itemsHash: 'ab'.repeat(32) }),
    `bind Noir,time:${time},items:${'ab'.repeat(32)}`
  )
  assert.throws(
    () => noirIdentityMessage({ kind: 'binding', time, itemsHash: 'invalid' }),
    /digest/
  )
  assert.equal(noirIdentityMessage(intent), gasStationWithdrawalMessage(intent))
  assert.throws(() => noirIdentityMessage({ ...intent, amount: '0' }), /withdrawal intent/)
  assert.throws(() => noirIdentityMessage({ ...intent, chain: 'unknown' }), /withdrawal intent/)
  assert.throws(
    () => noirIdentityMessage({ ...intent, recipient: '0x' + 'AB'.repeat(20) }),
    /withdrawal intent/
  )
})

test('Noir login proof uses index zero, raw SHA256, compact low-S signature', () => {
  const key = HDKey.fromMasterSeed(seed).derive("m/44'/133'/0'/0/0")
  const expected = secp256k1.ProjectivePoint.fromHex(key.publicKey).toHex(false)
  const time = Date.now()
  const proof = signNoirIdentityMessage(
    seed,
    expected,
    noirIdentityMessage({ kind: 'login', time })
  )
  assert.equal(proof.address, Buffer.from(key.publicKey).toString('hex'))
  const raw = Buffer.from(proof.signature, 'base64')
  assert.equal(raw.length, 64)
  assert.equal(secp256k1.Signature.fromCompact(raw).hasHighS(), false)
  assert.equal(
    secp256k1.verify(
      raw,
      sha256(new TextEncoder().encode(`login Noir,time:${time}`)),
      key.publicKey
    ),
    true
  )
  assert.throws(
    () =>
      signNoirIdentityMessage(
        seed,
        secp256k1
          .getPublicKey(new Uint8Array(32).fill(1), false)
          .reduce((hex, b) => hex + b.toString(16).padStart(2, '0'), ''),
        noirIdentityMessage({ kind: 'login', time })
      ),
    /identity mismatch/
  )
})
