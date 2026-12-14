import { test } from 'node:test'
import { expect } from '@playwright/test'

import { BackgroundNearDAppHandler } from '../../../../src/infrastructure/chains/near/index.ts'
import { NativeTransferProviderError } from '../../../../src/core/dapp/native-transfer-provider.ts'

const chainId = 'near:testnet'
const address = 'alice.testnet'
const otherAddress = 'bob.testnet'
const publicKey = `ed25519:${'1'.repeat(32)}`
const origin = 'https://dapp.example'
const connected = Object.freeze({ accountId: address })
const transfer = Object.freeze({
  receiverId: 'recipient.testnet',
  actions: [{ type: 'Transfer', params: { deposit: '1' } }]
})

function account(value = address) {
  return {
    context: {
      chainAccount: {
        id: `chain-account:${value}`,
        scope: { keyDomainId: 'key-domain:near:test', accountId: 'account:test', chainId },
        identity: { kind: 'account-identifier', value }
      },
      accountIndex: 0,
      publicKey,
      keyDomainSource: { kind: 'software', mnemonicWordCount: 24 }
    },
    reference: { walletId: 'key-domain:near:test', accountId: 'account:test' },
    address: value
  }
}

function harness({ approved = true, nativeResult = connected, nativeError = null } = {}) {
  const calls = []
  let current = account()
  const rpc = {
    async assertExpectedChain() {
      calls.push(['attest'])
    },
    async getAccessKey(accountId, key) {
      calls.push(['accessKey', accountId, key])
      return {
        nonce: '7',
        blockHash: '11111111111111111111111111111111',
        permission: { kind: 'full-access' }
      }
    },
    async broadcastSignedTransactionAndWait(transaction) {
      calls.push(['broadcast', transaction])
      return { transaction: { hash: 'hash' }, status: { SuccessValue: '' } }
    }
  }
  const handler = new BackgroundNearDAppHandler({
    native: {
      async request(request, requestOrigin, tab) {
        calls.push(['native', request, requestOrigin, tab])
        if (nativeError) throw nativeError
        return nativeResult
      },
      async notifyAccountsChanged() {},
      async prepareSessionAccountSelection() {
        return { accounts: [] }
      },
      async resolveSessionAccountSelection() {
        return { accounts: [] }
      },
      async getSessionAccounts() {
        return [address]
      }
    },
    network: { chainId, displayName: 'NEAR Testnet' },
    loadAuthorizedAccount: async () => current,
    requestApproval: async (requestOrigin, action, data) => {
      calls.push(['approval', requestOrigin, action, data])
      return { approved, requestId: 'approval:1' }
    },
    runActiveOperation: operation => operation(),
    signer: {
      async prepare(keyDomainId, payload) {
        calls.push(['prepare', keyDomainId, payload])
        const message = payload.kind === 'near-nep413-message'
        return {
          commandId: `signing-command:near:${message ? 'message' : 'transaction'}`,
          chainId,
          operation: message ? 'message' : 'transaction',
          summary: message
            ? { schema: 'near.nep413-message.v1', fields: { signerId: address } }
            : { schema: 'near.transaction.v1', fields: { signerId: address } },
          payloadFingerprint: { algorithm: 'sha256', digestHex: '11'.repeat(32) },
          execution: { kind: 'internal' },
          expiresAt: Date.now() + 60_000
        }
      },
      async confirm(keyDomainId, commandId) {
        calls.push(['confirm', keyDomainId, commandId])
        return commandId.includes(':message')
          ? {
              kind: 'signature',
              signature: { encoding: 'base64', value: 'AA==' },
              publicKey: 'ed25519:key',
              address
            }
          : {
              kind: 'signed-payload',
              payload: { encoding: 'base64', value: 'Ag==' },
              transactionId: 'hash'
            }
      },
      async cancel(keyDomainId, commandId) {
        calls.push(['cancel', keyDomainId, commandId])
      }
    },
    rpc
  })
  return {
    handler,
    calls,
    rpc,
    replaceAccount() {
      current = account(otherAddress)
    }
  }
}

function names(calls) {
  return calls.map(call => call[0])
}

test('connect returns the authorized account and surfaces a rejection', async () => {
  const approved = harness()
  await expect(
    approved.handler.request({ method: 'connect' }, origin, { pageUrl: 'https://dapp.example/app' })
  ).resolves.toBe(connected)
  expect(approved.calls).toEqual([
    [
      'native',
      { method: 'connect' },
      origin,
      { pageUrl: 'https://dapp.example/app' }
    ]
  ])

  const rejected = harness({
    nativeError: new NativeTransferProviderError(4001, 'User rejected the connection request.')
  })
  await expect(rejected.handler.request({ method: 'connect' }, origin, {})).rejects.toMatchObject({
    code: 4001,
    message: 'User rejected the connection request.'
  })
  expect(names(rejected.calls)).toEqual(['native'])
})

test('signTransaction returns signed bytes or rejects before confirmation', async () => {
  const approved = harness()
  await expect(
    approved.handler.request({ method: 'signTransaction', params: [transfer] }, origin, {})
  ).resolves.toBe('Ag==')
  expect(names(approved.calls)).toEqual(['attest', 'accessKey', 'prepare', 'approval', 'confirm'])
  expect(approved.calls.some(call => call[0] === 'broadcast')).toBe(false)
  expect(approved.calls.find(call => call[0] === 'approval')[2]).toBe('nearTransaction')

  const rejected = harness({ approved: false })
  await expect(
    rejected.handler.request({ method: 'signTransaction', params: [transfer] }, origin, {})
  ).rejects.toMatchObject({ code: 4001, message: 'User rejected the transaction request.' })
  expect(names(rejected.calls)).toEqual(['attest', 'accessKey', 'prepare', 'approval', 'cancel'])
  expect(rejected.calls.some(call => call[0] === 'confirm' || call[0] === 'broadcast')).toBe(false)
})

test('signMessage returns the signature or rejects before confirmation', async () => {
  const message = {
    message: 'hello',
    recipient: 'dapp.testnet',
    nonce: Array(32).fill(1),
    callbackUrl: null,
    state: 'state'
  }
  const approved = harness()
  await expect(
    approved.handler.request({ method: 'signMessage', params: [message] }, origin, {})
  ).resolves.toEqual({
    accountId: address,
    publicKey: 'ed25519:key',
    signature: 'AA==',
    state: 'state'
  })
  expect(names(approved.calls)).toEqual(['prepare', 'approval', 'confirm'])
  expect(approved.calls.find(call => call[0] === 'approval')[2]).toBe('nearMessage')

  const rejected = harness({ approved: false })
  await expect(
    rejected.handler.request({ method: 'signMessage', params: [message] }, origin, {})
  ).rejects.toMatchObject({ code: 4001, message: 'User rejected the message request.' })
  expect(names(rejected.calls)).toEqual(['prepare', 'approval', 'cancel'])
})

test('rejects a NEAR signature when the active account changes after approval', async () => {
  const state = harness()
  const loadAuthorizedAccount = async () => {
    state.calls.push(['account'])
    return state.calls.filter(call => call[0] === 'approval').length > 0
      ? account(otherAddress)
      : account()
  }
  state.handler = new BackgroundNearDAppHandler({
    native: {
      async request() {
        return connected
      },
      async notifyAccountsChanged() {},
      async prepareSessionAccountSelection() {
        return { accounts: [] }
      },
      async resolveSessionAccountSelection() {
        return { accounts: [] }
      },
      async getSessionAccounts() {
        return [address]
      }
    },
    network: { chainId, displayName: 'NEAR Testnet' },
    loadAuthorizedAccount,
    requestApproval: async () => {
      state.calls.push(['approval'])
      return { approved: true, requestId: 'approval:1' }
    },
    runActiveOperation: operation => operation(),
    signer: {
      async prepare() {
        state.calls.push(['prepare'])
        return {
          commandId: 'signing-command:near:transaction',
          chainId,
          operation: 'transaction',
          summary: { schema: 'near.transaction.v1', fields: { signerId: address } },
          payloadFingerprint: { algorithm: 'sha256', digestHex: '11'.repeat(32) },
          execution: { kind: 'internal' },
          expiresAt: Date.now() + 60_000
        }
      },
      async confirm() {
        state.calls.push(['confirm'])
        return {
          kind: 'signed-payload',
          payload: { encoding: 'base64', value: 'Ag==' },
          transactionId: 'hash'
        }
      },
      async cancel() {
        state.calls.push(['cancel'])
      }
    },
    rpc: {
      async assertExpectedChain() {
        state.calls.push(['attest'])
      },
      async getAccessKey() {
        state.calls.push(['accessKey'])
        return {
          nonce: '7',
          blockHash: '11111111111111111111111111111111',
          permission: { kind: 'full-access' }
        }
      },
      async broadcastSignedTransactionAndWait() {
        state.calls.push(['broadcast'])
        return { transaction: { hash: 'hash' } }
      }
    }
  })

  await expect(
    state.handler.request({ method: 'signTransaction', params: [transfer] }, origin, {})
  ).rejects.toMatchObject({
    code: 4100,
    message: 'The active NEAR account changed. Review the transaction again.'
  })
  expect(names(state.calls)).toEqual([
    'account',
    'attest',
    'accessKey',
    'prepare',
    'approval',
    'account',
    'cancel'
  ])
  expect(state.calls.some(call => call[0] === 'confirm' || call[0] === 'broadcast')).toBe(false)
})

test('a failed NEAR broadcast stays recoverable after the signature is confirmed', async () => {
  const state = harness()
  state.rpc.broadcastSignedTransactionAndWait = async () => {
    state.calls.push(['broadcast'])
    throw new Error('RPC failed')
  }
  await expect(
    state.handler.request({ method: 'signAndSendTransaction', params: [transfer] }, origin, {})
  ).rejects.toThrow('RPC failed')
  expect(names(state.calls)).toEqual([
    'attest',
    'accessKey',
    'prepare',
    'approval',
    'confirm',
    'broadcast'
  ])
  expect(state.calls.some(call => call[0] === 'cancel')).toBe(false)
})
