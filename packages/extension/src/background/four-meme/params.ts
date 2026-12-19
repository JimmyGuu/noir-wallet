import { ShieldProviderError } from '@/core/dapp/shield-provider'
import type { Network } from '@/types'
import { FOUR_MEME_BSC_ZEC, FOUR_MEME_CHAIN_ID } from './origin'
import type { FourMemeDirection } from './store'

const FOUR_MEME_TOKEN = `eip155:56/erc20:${FOUR_MEME_BSC_ZEC}`

export interface FourMemeScope {
  readonly network: Network
  readonly keyDomainId: string
  readonly accountId: string
}

export interface FourMemeParams {
  readonly chain: string
  readonly token: { readonly chainId: string; readonly assetId: string }
  readonly referenceId: string
}

function normalizeChain(value: unknown): string {
  if (value === 56 || value === '56' || value === 'eip155:56') return FOUR_MEME_CHAIN_ID
  throw new ShieldProviderError(-32602, 'Shield chain ID is invalid.')
}

export function parseFourMemeParams(value: unknown): FourMemeParams {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ShieldProviderError(-32602, 'four.meme parameters are invalid.')
  }
  const record = value as Record<string, unknown>
  const keys = Object.keys(record)
  if (keys.length !== 3 || !keys.every(key => ['chain', 'token', 'referenceId'].includes(key))) {
    throw new ShieldProviderError(-32602, 'four.meme parameters are invalid.')
  }
  const chain = normalizeChain(record.chain)
  if (typeof record.token !== 'object' || record.token === null || Array.isArray(record.token)) {
    throw new ShieldProviderError(-32602, 'Shield token is invalid.')
  }
  const token = record.token as Record<string, unknown>
  const tokenChain = normalizeChain(token.chainId)
  if (typeof token.assetId !== 'string') {
    throw new ShieldProviderError(-32602, 'Shield token is invalid.')
  }
  const assetId = token.assetId.toLowerCase()
  if (tokenChain !== chain || assetId !== FOUR_MEME_TOKEN) {
    throw new ShieldProviderError(-32602, 'Shield token is invalid.')
  }
  if (typeof record.referenceId !== 'string') {
    throw new ShieldProviderError(-32602, 'four.meme reference ID is invalid.')
  }
  const referenceId = record.referenceId.trim()
  if (referenceId.length === 0 || referenceId.length > 128) {
    throw new ShieldProviderError(-32602, 'four.meme reference ID is invalid.')
  }
  return Object.freeze({
    chain,
    token: Object.freeze({ chainId: tokenChain, assetId: FOUR_MEME_TOKEN }),
    referenceId
  })
}

function readAmount(value: unknown): string {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value !== value.trim() ||
    value.length > 128
  ) {
    throw new ShieldProviderError(-32602, 'Shield amount is invalid.')
  }
  return value
}

export function readFourMemeExecution(
  params: unknown,
  direction: FourMemeDirection
): {
  amount: string
  params: FourMemeParams
  quoteId: string
  build: unknown
  review: unknown
} {
  if (typeof params !== 'object' || params === null || Array.isArray(params)) {
    throw new ShieldProviderError(-32602, 'Shield request params must be an object.')
  }
  const record = params as Record<string, unknown>
  const scopeKey = direction === 'unshield' ? 'unshield' : 'fourMeme'
  const forbidden = direction === 'unshield' ? 'fourMeme' : 'unshield'
  const keys = Object.keys(record)
  const allowed = ['layer', 'amount', scopeKey, 'quoteId', 'build', 'review']
  if (
    record.layer !== 'near-confidential' ||
    Object.prototype.hasOwnProperty.call(record, forbidden) ||
    Object.prototype.hasOwnProperty.call(record, 'source') ||
    Object.prototype.hasOwnProperty.call(record, 'destination') ||
    keys.length !== allowed.length ||
    keys.some(key => !allowed.includes(key))
  ) {
    throw new ShieldProviderError(
      -32602,
      direction === 'unshield' ? 'Shield transfer is invalid.' : 'Shield receive is invalid.'
    )
  }
  if (
    typeof record.quoteId !== 'string' ||
    record.quoteId.length === 0 ||
    record.quoteId.length > 128
  ) {
    throw new ShieldProviderError(-32602, 'Shield quote ID is invalid.')
  }
  return {
    amount: readAmount(record.amount),
    params: parseFourMemeParams(record[scopeKey]),
    quoteId: record.quoteId,
    build: record.build,
    review: record.review
  }
}

export function isFourMemeQueryMethod(method: string): boolean {
  return (
    method === 'shield_getReceivingAddress' ||
    method === 'shield_getBalance' ||
    method === 'shield_getShieldStatus'
  )
}

export function hasFourMemeExecutionScope(method: string, params: unknown): boolean {
  if (typeof params !== 'object' || params === null || Array.isArray(params)) return false
  const record = params as Record<string, unknown>
  if (method === 'shield_receive') {
    return Object.prototype.hasOwnProperty.call(record, 'fourMeme')
  }
  if (method === 'shield_transfer') {
    return Object.prototype.hasOwnProperty.call(record, 'unshield')
  }
  return false
}

export function readFourMemeQuery(
  method: string,
  params: unknown
): {
  direction: FourMemeDirection
  params: FourMemeParams
} {
  if (typeof params !== 'object' || params === null || Array.isArray(params)) {
    throw new ShieldProviderError(-32602, 'four.meme parameters are invalid.')
  }
  const record = params as Record<string, unknown>
  const hasFourMeme = Object.prototype.hasOwnProperty.call(record, 'fourMeme')
  const hasUnshield = Object.prototype.hasOwnProperty.call(record, 'unshield')
  if (method === 'shield_getShieldStatus') {
    if (hasFourMeme === hasUnshield) {
      throw new ShieldProviderError(-32602, 'four.meme parameters are invalid.')
    }
    const keys = Object.keys(record)
    if (keys.length !== 1) {
      throw new ShieldProviderError(-32602, 'four.meme parameters are invalid.')
    }
    return {
      direction: hasUnshield ? 'unshield' : 'shield',
      params: parseFourMemeParams(hasUnshield ? record.unshield : record.fourMeme)
    }
  }
  if (!hasFourMeme || hasUnshield || Object.keys(record).length !== 1) {
    throw new ShieldProviderError(-32602, 'four.meme parameters are invalid.')
  }
  return { direction: 'shield', params: parseFourMemeParams(record.fourMeme) }
}
