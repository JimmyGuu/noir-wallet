import { NativeTransferProviderError } from '@/core/dapp/native-transfer-provider'
import { parseCanonicalBase64 } from '../solana-rpc-codecs'
import type { SolanaBroadcastOptions, SolanaRpcCommitment } from '../solana-rpc-types'

const MAXIMUM_TRANSACTION_BYTES = 1_232

export interface SolanaDAppTransactionOptions extends SolanaBroadcastOptions {
  readonly commitment?: SolanaRpcCommitment
}

export function parseSolanaDappTransactionBytes(value: string): Uint8Array {
  try {
    return parseCanonicalBase64(value, MAXIMUM_TRANSACTION_BYTES, 'Solana transaction')
  } catch {
    throw new NativeTransferProviderError(-32602, 'Solana transaction is invalid.')
  }
}

export function parseTransactionOptions(
  value: unknown,
  allowSendOptions: boolean
): SolanaDAppTransactionOptions | undefined {
  if (value === undefined) return undefined
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new NativeTransferProviderError(-32602, 'Solana transaction options are invalid.')
  }
  const allowedKeys = allowSendOptions
    ? ['preflightCommitment', 'minContextSlot', 'commitment', 'skipPreflight', 'maxRetries']
    : ['preflightCommitment', 'minContextSlot']
  if (Object.keys(value).some(key => !allowedKeys.includes(key))) {
    throw new NativeTransferProviderError(-32602, 'Solana transaction options are invalid.')
  }
  const readCommitment = (key: 'preflightCommitment' | 'commitment') => {
    const commitment = Reflect.get(value, key)
    if (
      commitment !== undefined &&
      commitment !== 'processed' &&
      commitment !== 'confirmed' &&
      commitment !== 'finalized'
    ) {
      throw new NativeTransferProviderError(-32602, 'Solana transaction commitment is invalid.')
    }
    return commitment as SolanaRpcCommitment | undefined
  }
  const readInteger = (key: 'minContextSlot' | 'maxRetries') => {
    const number = Reflect.get(value, key)
    if (number !== undefined && (!Number.isSafeInteger(number) || (number as number) < 0)) {
      throw new NativeTransferProviderError(-32602, `Solana ${key} is invalid.`)
    }
    return number as number | undefined
  }
  const preflightCommitment = readCommitment('preflightCommitment')
  const minContextSlot = readInteger('minContextSlot')
  const commitment = allowSendOptions ? readCommitment('commitment') : undefined
  const skipPreflight = Reflect.get(value, 'skipPreflight')
  if (skipPreflight !== undefined && typeof skipPreflight !== 'boolean') {
    throw new NativeTransferProviderError(-32602, 'Solana skipPreflight is invalid.')
  }
  const maxRetries = allowSendOptions ? readInteger('maxRetries') : undefined
  return Object.freeze({
    ...(preflightCommitment === undefined ? {} : { preflightCommitment }),
    ...(minContextSlot === undefined ? {} : { minContextSlot }),
    ...(commitment === undefined ? {} : { commitment }),
    ...(allowSendOptions && skipPreflight !== undefined ? { skipPreflight } : {}),
    ...(maxRetries === undefined ? {} : { maxRetries })
  })
}

export function parseTransactionParameter(
  params: readonly unknown[] | undefined,
  allowSendOptions = false
): { readonly transaction: string; readonly options?: SolanaDAppTransactionOptions } {
  if (
    !Array.isArray(params) ||
    params.length < 1 ||
    params.length > 2 ||
    typeof params[0] !== 'string'
  ) {
    throw new NativeTransferProviderError(
      -32602,
      'Solana transaction signing requires one canonical base64 transaction.'
    )
  }
  parseSolanaDappTransactionBytes(params[0])
  const options = parseTransactionOptions(params[1], allowSendOptions)
  return Object.freeze({ transaction: params[0], ...(options === undefined ? {} : { options }) })
}

export function parseTransactionListParameter(
  params: readonly unknown[] | undefined
): readonly string[] {
  if (!Array.isArray(params) || params.length !== 1 || !Array.isArray(params[0])) {
    throw new NativeTransferProviderError(
      -32602,
      'Solana batch signing requires one transaction array.'
    )
  }
  if (params[0].length === 0 || params[0].length > 16) {
    throw new NativeTransferProviderError(-32602, 'Solana batch size must be between 1 and 16.')
  }
  return Object.freeze(
    params[0].map(transaction => parseTransactionParameter([transaction]).transaction)
  )
}

export function parseMessageParameter(params: readonly unknown[] | undefined): Uint8Array {
  if (!Array.isArray(params) || params.length !== 1 || typeof params[0] !== 'string') {
    throw new NativeTransferProviderError(-32602, 'Solana message signing requires base64 bytes.')
  }
  try {
    return parseCanonicalBase64(params[0], 256 * 1024, 'Solana message')
  } catch {
    throw new NativeTransferProviderError(-32602, 'Solana message is invalid.')
  }
}
