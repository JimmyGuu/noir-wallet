import * as transactions from 'near-api-js/lib/transaction.js'
import * as utils from 'near-api-js/lib/utils/index.js'
import { parseNearAccountId, parseNearBase58, parseNearPublicKey } from '@/core/chains/near'
import { parseSigningSummary, type NearTransactionSummary } from '@/core/keyring/domain'
import type { NearTransactionSigningPreparePayload } from '@/core/keyring/ports'
import { base64ToBytes, bytesToBase64 } from '@/lib/bytes'

export interface LedgerNearPreparedPayload {
  readonly payloadBase64: string
  readonly summary: NearTransactionSummary
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`Invalid ${label}`)
  }
  return value as Record<string, unknown>
}

function text(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.length === 0) throw new Error(`Invalid ${label}`)
  return value
}

function decimal(value: unknown, label: string): string {
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]*)$/.test(value)) {
    throw new Error(`Invalid ${label}`)
  }
  return value
}

async function canonicalBase64Content(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes).buffer)
  return Object.freeze({
    encoding: 'base64' as const,
    value: btoa(String.fromCharCode(...bytes)),
    byteLength: bytes.byteLength,
    sha256: [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('')
  })
}

export async function buildLedgerNearTransaction(
  payload: NearTransactionSigningPreparePayload,
  registeredPublicKey: string,
  registeredAccountId: string
): Promise<LedgerNearPreparedPayload> {
  const transaction = record(payload.transaction, 'NEAR transaction')
  const signerId = parseNearAccountId(transaction.signerId)
  if (
    signerId !== registeredAccountId ||
    transaction.chainId !== payload.chainId ||
    transaction.accountIndex !== payload.accountIndex
  ) {
    throw new Error('NEAR transaction does not match the registered Ledger account')
  }
  const receiverId = parseNearAccountId(transaction.receiverId)
  const nonce = decimal(transaction.nonce, 'NEAR nonce')
  const blockHash = parseNearBase58(transaction.blockHash, 32, 'NEAR block hash')
  const publicKey = parseNearPublicKey(registeredPublicKey)
  if (
    !Array.isArray(transaction.actions) ||
    transaction.actions.length === 0 ||
    transaction.actions.length > 100
  ) {
    throw new Error('Invalid NEAR actions')
  }
  const actions: transactions.Action[] = []
  const actionSummaries: NearTransactionSummary['fields']['actions'][number][] = []
  for (const value of transaction.actions) {
    const action = record(value, 'NEAR action')
    if (action.type === 'transfer') {
      const depositYocto = decimal(action.depositYocto, 'NEAR transfer deposit')
      actions.push(transactions.transfer(BigInt(depositYocto)))
      actionSummaries.push(Object.freeze({ kind: 'transfer', depositYocto }))
    } else if (action.type === 'functionCall') {
      const methodName = text(action.methodName, 'NEAR method')
      const args = base64ToBytes(text(action.args, 'NEAR function args'))
      const gas = decimal(action.gas, 'NEAR gas')
      const depositYocto = decimal(action.depositYocto, 'NEAR function deposit')
      actions.push(transactions.functionCall(methodName, args, BigInt(gas), BigInt(depositYocto)))
      actionSummaries.push(
        Object.freeze({
          kind: 'function-call',
          methodName,
          args: await canonicalBase64Content(args),
          gas,
          depositYocto
        })
      )
    } else {
      throw new Error('Ledger NEAR does not support this action')
    }
  }
  const unsigned = transactions.createTransaction(
    signerId,
    utils.PublicKey.from(publicKey),
    receiverId,
    BigInt(nonce),
    actions,
    utils.serialize.base_decode(blockHash)
  )
  const encoded = transactions.encodeTransaction(unsigned)
  const summary = parseSigningSummary(
    {
      schema: 'near.transaction.v1',
      chainId: payload.chainId,
      operation: 'transaction',
      review: { level: 'standard', issues: [] },
      fields: {
        signerId,
        publicKey,
        nonce,
        receiverId,
        blockHash,
        actions: actionSummaries
      }
    },
    { family: 'near', chainId: payload.chainId, operation: 'transaction' }
  ) as NearTransactionSummary
  return Object.freeze({ payloadBase64: bytesToBase64(encoded), summary })
}
