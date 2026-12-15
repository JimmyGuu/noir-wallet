import { test } from 'node:test'
import { expect } from '@playwright/test'

import { BackgroundSolanaDAppHandler } from '../../../../src/infrastructure/chains/solana/index.ts'
import { NativeTransferProviderError } from '../../../../src/core/dapp/native-transfer-provider.ts'

const chainId = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1'
const address = 'HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk'
const otherAddress = 'SysvarRent111111111111111111111111111111111'
const transaction = 'AQ=='
const origin = 'https://dapp.example'
const connected = Object.freeze({ publicKey: address })

function account(value = address) {
  return {
    context: {
      chainAccount: {
        id: 'chain-account:solana:test',
        scope: { keyDomainId: 'key-domain:solana:test', accountId: 'account:test', chainId },
        identity: { kind: 'account-identifier', value }
      },
      accountIndex: 0,
      keyDomainSource: { kind: 'software', mnemonicWordCount: 24 }
    },
    reference: { walletId: 'key-domain:solana:test', accountId: 'account:test' },
    address: value
  }
}

function harness({ approved = true, nativeResult = connected, nativeError = null } = {}) {
  const calls = []
  let current = account()
  const native = {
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
  }
  const signer = {
    async prepare(keyDomainId, payload) {
      calls.push(['prepare', keyDomainId, payload])
      const message = payload.kind === 'solana-message'
      return {
        commandId: 'signing-command:solana:dapp',
        chainId,
        operation: message ? 'message' : 'transaction',
        summary: message
          ? { schema: 'solana.message.v1', fields: { signer: address } }
          : {
              schema: 'solana.transaction.v1',
              review: { level: 'standard', issues: [] },
              fields: { requiredSigners: [address] }
            },
        payloadFingerprint: { algorithm: 'sha256', digestHex: '11'.repeat(32) },
        execution: { kind: 'internal' },
        expiresAt: Date.now() + 60_000
      }
    },
    async confirm(keyDomainId, commandId) {
      calls.push(['confirm', keyDomainId, commandId])
      const message = calls.some(call => call[0] === 'prepare' && call[2].kind === 'solana-message')
      return message
        ? {
            kind: 'signature',
            signature: { encoding: 'utf8', value: '1'.repeat(64) },
            publicKey: address,
            address
          }
        : {
            kind: 'signed-payload',
            payload: { encoding: 'base64', value: 'Ag==' },
            transactionId: 'signature'
          }
    },
    async cancel(keyDomainId, commandId) {
      calls.push(['cancel', keyDomainId, commandId])
    }
  }
  const rpc = {
    async broadcastSignedTransaction(value, signal, options) {
      calls.push(['broadcast', value, signal, options])
      return 'broadcast-signature'
    },
    async getSignatureStatus(value) {
      calls.push(['status', value])
      return { status: 'finalized', contextSlot: 1, slot: 1, confirmations: null }
    }
  }
  const handler = new BackgroundSolanaDAppHandler({
    native,
    network: { chainId, displayName: 'Solana Devnet' },
    signer,
    rpc,
    loadAuthorizedAccount: async () => current,
    requestApproval: async (requestOrigin, action, data) => {
      calls.push(['approval', requestOrigin, action, data])
      return { approved, requestId: 'approval:1' }
    },
    runActiveOperation: operation => operation()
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

test('signMessage returns the signature or rejects before confirmation', async () => {
  const approved = harness()
  await expect(
    approved.handler.request({ method: 'signMessage', params: ['aGVsbG8='] }, origin, {})
  ).resolves.toEqual({ signature: '1'.repeat(64), publicKey: address, address })
  expect(names(approved.calls)).toEqual(['prepare', 'approval', 'confirm'])
  expect(approved.calls[1][2]).toBe('solanaMessage')

  const rejected = harness({ approved: false })
  await expect(
    rejected.handler.request({ method: 'signMessage', params: ['aGVsbG8='] }, origin, {})
  ).rejects.toMatchObject({ code: 4001, message: 'User rejected the message request.' })
  expect(names(rejected.calls)).toEqual(['prepare', 'approval', 'cancel'])
})

test('signTransaction returns signed bytes or rejects before confirmation', async () => {
  const approved = harness()
  await expect(
    approved.handler.request({ method: 'signTransaction', params: [transaction] }, origin, {})
  ).resolves.toBe('Ag==')
  expect(names(approved.calls)).toEqual(['prepare', 'approval', 'confirm'])
  expect(approved.calls.some(call => call[0] === 'broadcast')).toBe(false)
  expect(approved.calls[1][2]).toBe('solanaTransaction')

  const rejected = harness({ approved: false })
  await expect(
    rejected.handler.request({ method: 'signTransaction', params: [transaction] }, origin, {})
  ).rejects.toMatchObject({ code: 4001, message: 'User rejected the transaction request.' })
  expect(names(rejected.calls)).toEqual(['prepare', 'approval', 'cancel'])
})

test('signAndSendTransaction broadcasts after approval and rejects without broadcasting', async () => {
  const approved = harness()
  await expect(
    approved.handler.request({ method: 'signAndSendTransaction', params: [transaction] }, origin, {})
  ).resolves.toBe('broadcast-signature')
  expect(names(approved.calls)).toEqual(['prepare', 'approval', 'confirm', 'broadcast'])

  const rejected = harness({ approved: false })
  await expect(
    rejected.handler.request({ method: 'signAndSendTransaction', params: [transaction] }, origin, {})
  ).rejects.toMatchObject({ code: 4001, message: 'User rejected the transaction request.' })
  expect(names(rejected.calls)).toEqual(['prepare', 'approval', 'cancel'])
  expect(rejected.calls.some(call => call[0] === 'broadcast')).toBe(false)
})

test('rejects a Solana signature when the active account changes after approval', async () => {
  const state = harness()
  state.handler = new BackgroundSolanaDAppHandler({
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
    network: { chainId, displayName: 'Solana Devnet' },
    signer: {
      async prepare() {
        state.calls.push(['prepare'])
        return {
          commandId: 'signing-command:solana:dapp',
          chainId,
          operation: 'transaction',
          summary: {
            schema: 'solana.transaction.v1',
            review: { level: 'standard', issues: [] },
            fields: { requiredSigners: [address] }
          },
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
          transactionId: 'signature'
        }
      },
      async cancel() {
        state.calls.push(['cancel'])
      }
    },
    rpc: {
      async broadcastSignedTransaction() {
        state.calls.push(['broadcast'])
        return 'broadcast-signature'
      },
      async getSignatureStatus() {
        return { status: 'finalized', contextSlot: 1, slot: 1, confirmations: null }
      }
    },
    loadAuthorizedAccount: async () => {
      state.calls.push(['account'])
      return state.calls.filter(call => call[0] === 'approval').length > 0
        ? account(otherAddress)
        : account()
    },
    requestApproval: async () => {
      state.calls.push(['approval'])
      return { approved: true, requestId: 'approval:1' }
    },
    runActiveOperation: operation => operation()
  })

  await expect(
    state.handler.request({ method: 'signTransaction', params: [transaction] }, origin, {})
  ).rejects.toMatchObject({
    code: 4100,
    message: 'The active Solana account changed. Review the transaction again.'
  })
  expect(names(state.calls)).toEqual(['account', 'prepare', 'approval', 'account', 'cancel'])
  expect(state.calls.some(call => call[0] === 'confirm' || call[0] === 'broadcast')).toBe(false)
})

test('a failed Solana broadcast stays recoverable after the signature is confirmed', async () => {
  const state = harness()
  state.rpc.broadcastSignedTransaction = async () => {
    state.calls.push(['broadcast'])
    throw new Error('RPC failed')
  }
  await expect(
    state.handler.request({ method: 'signAndSendTransaction', params: [transaction] }, origin, {})
  ).rejects.toThrow('RPC failed')
  expect(names(state.calls)).toEqual(['prepare', 'approval', 'confirm', 'broadcast'])
  expect(state.calls.some(call => call[0] === 'cancel')).toBe(false)
})
