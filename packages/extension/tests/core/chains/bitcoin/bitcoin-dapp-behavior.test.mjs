import { test } from 'node:test'
import { expect } from '@playwright/test'

import { BackgroundBitcoinDAppHandler } from '../../../../src/infrastructure/chains/bitcoin/index.ts'
import { BITCOIN_NETWORKS } from '../../../../src/config/networks'

const address = 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu'
const otherAddress = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'
const publicKey = `0x02${'22'.repeat(32)}`
const otherPublicKey = `0x03${'33'.repeat(32)}`
const origin = 'https://dapp.example'
const transactionId = 'transaction:bitcoin:dapp-1'

const account = {
  generationId: 'storage-v2-generation:1',
  chainAccount: {
    id: 'chain-account:bitcoin:1',
    scope: {
      keyDomainId: 'wallet-1',
      accountId: 'account-1',
      chainId: BITCOIN_NETWORKS.mainnet.chainId
    },
    derivation: { scheme: 'bip84', path: "m/84'/0'/0'" },
    identity: { kind: 'account-identifier', value: address },
    createdAt: 1_700_000_000_000
  },
  accountIndex: 0,
  keyDomainSource: { kind: 'software', mnemonicWordCount: 24 }
}

function signingSummary(kind) {
  if (kind === 'bitcoin-bip322-message') {
    return {
      schema: 'bitcoin.bip322-message.v1',
      chainId: account.chainAccount.scope.chainId,
      operation: 'message',
      review: { level: 'standard', issues: [] },
      fields: {
        address,
        message: { encoding: 'utf8', value: 'hello', byteLength: 5, sha256: '00'.repeat(32) }
      }
    }
  }
  return {
    schema: 'bitcoin.psbt.v1',
    chainId: account.chainAccount.scope.chainId,
    operation: 'transaction',
    review: { level: 'standard', issues: [] },
    fields: {
      psbtVersion: 0,
      signer: address,
      inputs: [],
      outputs: [],
      signingInputIndexes: [0],
      totalInputSats: '1000',
      totalOutputSats: '900',
      feeSats: '100'
    }
  }
}

function harness({
  rejectActions = [],
  changeAccountAfterApproval = false,
  submissionStatus = 'broadcast'
} = {}) {
  const calls = []
  const rejectedTransfers = []
  let authorization = null
  let changed = false
  const approval = {
    async requestExternalApproval(requestOrigin, action, data) {
      calls.push(['approval', requestOrigin, action, data])
      if (changeAccountAfterApproval && action === 'bitcoinMessage') changed = true
      return { approved: !rejectActions.includes(action), requestId: `approval-${calls.length}` }
    },
    async broadcastProviderEvent() {},
    cancelPendingApprovals() {
      return 0
    }
  }
  const signer = {
    async prepare(_keyDomainId, payload) {
      calls.push(['prepare', payload.kind])
      return {
        commandId: `signing-command:${payload.kind}`,
        chainId: payload.chainId,
        operation: payload.kind === 'bitcoin-psbt' ? 'transaction' : 'message',
        summary: signingSummary(payload.kind),
        payloadFingerprint: { algorithm: 'sha256', digestHex: '11'.repeat(32) },
        execution: { kind: 'internal' },
        expiresAt: Date.now() + 60_000
      }
    },
    async confirm(_keyDomainId, commandId) {
      calls.push(['confirm', commandId])
      return {
        kind: 'signature',
        signature: { encoding: 'utf8', value: 'smp-noir-signature' },
        publicKey,
        address
      }
    },
    async cancel(_keyDomainId, commandId) {
      calls.push(['cancel', commandId])
    }
  }
  const transferController = {
    async prepare() {
      calls.push(['transfer-prepare'])
      return {
        graph: { root: { id: transactionId } },
        review: {
          chainId: account.chainAccount.scope.chainId,
          operation: 'transaction',
          summary: signingSummary('bitcoin-psbt'),
          payloadFingerprint: { algorithm: 'sha256', digestHex: '33'.repeat(32) },
          expiresAt: Date.now() + 60_000
        }
      }
    },
    async approveForDApp(_transactionId, _payloadFingerprint, authorize) {
      calls.push(['transfer-approve'])
      await authorize(account)
      return {
        status: submissionStatus,
        graph: {
          root: { id: transactionId },
          segments: [{ role: 'origin', evidence: { transactionHash: '44'.repeat(32) } }]
        }
      }
    },
    async reject(id) {
      calls.push(['transfer-reject', id])
      rejectedTransfers.push(id)
    }
  }
  const handler = new BackgroundBitcoinDAppHandler({
    network: BITCOIN_NETWORKS.mainnet,
    manager: {
      async getAllConnections() {
        return []
      },
      async getChainAuthorization() {
        return authorization
      },
      async setChainAuthorizedAccounts(_requestOrigin, _tabInfo, chainId, accounts, binding) {
        authorization = { chainId, accounts, binding }
      },
      async removeChainAuthorization() {
        authorization = null
      }
    },
    approval,
    loadActiveContext: async () => account,
    hasUnlockSession: async () => true,
    runActiveOperation: operation => operation(),
    getAddressType: async () => 'p2wpkh',
    transferController,
    derivation: {
      deriveAddress: async () =>
        changed ? { address: otherAddress, publicKey: otherPublicKey } : { address, publicKey }
    },
    signer,
    rpc: { broadcastRawTransaction: async () => '55'.repeat(32) },
    portfolio: { refreshActiveSource: async () => null }
  })
  return { handler, calls, rejectedTransfers }
}

function names(calls) {
  return calls.map(call => call[0])
}

test('connect returns the active account and a rejection leaves the site unauthorized', async () => {
  const approved = harness()
  await expect(approved.handler.request({ method: 'connect' }, origin, {})).resolves.toEqual({
    address,
    publicKey: publicKey.slice(2)
  })
  expect(approved.calls.map(call => call[2])).toEqual(['bitcoinConnect'])

  const rejected = harness({ rejectActions: ['bitcoinConnect'] })
  await expect(rejected.handler.request({ method: 'connect' }, origin, {})).rejects.toMatchObject({
    code: 4001,
    message: 'User rejected the connection request.'
  })
  expect(names(rejected.calls)).toEqual(['approval'])
})

test('signMessage returns the signature or rejects before confirmation', async () => {
  const approved = harness()
  await approved.handler.request({ method: 'connect' }, origin, {})
  approved.calls.length = 0
  await expect(
    approved.handler.request(
      { method: 'signMessage', params: ['hello', 'bip322-simple'] },
      origin,
      {}
    )
  ).resolves.toBe('smp-noir-signature')
  expect(names(approved.calls)).toEqual(['prepare', 'approval', 'confirm'])
  expect(approved.calls[1][2]).toBe('bitcoinMessage')

  const rejected = harness({ rejectActions: ['bitcoinMessage'] })
  await rejected.handler.request({ method: 'connect' }, origin, {})
  rejected.calls.length = 0
  await expect(
    rejected.handler.request(
      { method: 'signMessage', params: ['hello', 'bip322-simple'] },
      origin,
      {}
    )
  ).rejects.toMatchObject({ code: 4001, message: 'User rejected the signature request.' })
  expect(names(rejected.calls)).toEqual(['prepare', 'approval', 'cancel'])
})

test('sendBitcoin broadcasts after approval and rejects the prepared transfer when declined', async () => {
  const approved = harness()
  await approved.handler.request({ method: 'connect' }, origin, {})
  approved.calls.length = 0
  await expect(
    approved.handler.request({ method: 'sendBitcoin', params: [address, 42] }, origin, {})
  ).resolves.toBe('44'.repeat(32))
  expect(names(approved.calls)).toEqual(['transfer-prepare', 'approval', 'transfer-approve'])
  expect(approved.calls[1][2]).toBe('bitcoinTransaction')
  expect(approved.rejectedTransfers).toEqual([])

  const rejected = harness({ rejectActions: ['bitcoinTransaction'] })
  await rejected.handler.request({ method: 'connect' }, origin, {})
  rejected.calls.length = 0
  await expect(
    rejected.handler.request({ method: 'sendBitcoin', params: [address, 42] }, origin, {})
  ).rejects.toMatchObject({ code: 4001, message: 'User rejected the transaction request.' })
  expect(rejected.rejectedTransfers).toEqual([transactionId])
  expect(names(rejected.calls)).toEqual(['transfer-prepare', 'approval', 'transfer-reject'])
})

test('rejects a Bitcoin signature when the active account changes after approval', async () => {
  const state = harness({ changeAccountAfterApproval: true })
  await state.handler.request({ method: 'connect' }, origin, {})
  state.calls.length = 0
  await expect(
    state.handler.request({ method: 'signMessage', params: ['hello', 'bip322-simple'] }, origin, {})
  ).rejects.toMatchObject({
    code: 4100,
    message: 'The active Bitcoin account changed. Review the signature request again.'
  })
  expect(names(state.calls)).toEqual(['prepare', 'approval', 'cancel'])
  expect(state.calls.some(call => call[0] === 'confirm')).toBe(false)
})

test('a signed Bitcoin send stays recoverable when broadcast is still pending', async () => {
  const state = harness({ submissionStatus: 'signed-pending-broadcast' })
  await state.handler.request({ method: 'connect' }, origin, {})
  state.calls.length = 0
  await expect(
    state.handler.request({ method: 'sendBitcoin', params: [address, 42] }, origin, {})
  ).rejects.toMatchObject({
    code: 4900,
    message: 'The signed Bitcoin transaction is pending automatic broadcast recovery.'
  })
  expect(state.rejectedTransfers).toEqual([])
  expect(names(state.calls)).toEqual(['transfer-prepare', 'approval', 'transfer-approve'])
})
