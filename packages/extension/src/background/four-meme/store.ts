import type { Network } from '@/types'

export const FOUR_MEME_STATUSES = Object.freeze([
  'awaiting-deposit',
  'ready-to-shield',
  'awaiting-approval',
  'awaiting-gas',
  'funding-gas',
  'setting-up-account',
  'bridging',
  'confidential-processing',
  'confirming',
  'completed',
  'rejected',
  'failed',
  'recovery-required'
] as const)

export type FourMemeStatusName = (typeof FOUR_MEME_STATUSES)[number]
export type FourMemeDirection = 'shield' | 'unshield'

export interface FourMemeReceivingRecord {
  readonly createdAt: number
  readonly referenceId: string
  readonly index: number
  readonly address: string
  readonly subAccountId: string
}

export interface FourMemeStatusRecord {
  readonly status: FourMemeStatusName
  readonly referenceId: string
  readonly transactionHash?: string
  readonly updatedAt: number
}

interface AccountBatch {
  nextIndex: number
  records: FourMemeReceivingRecord[]
  recovered: FourMemeReceivingRecord[]
}

const locks = new Map<string, Promise<void>>()

function batchKey(network: Network, keyDomainId: string, accountId: string): string {
  return `four-meme:batch:${network}:${keyDomainId}:${accountId}`
}

function statusKey(
  network: Network,
  keyDomainId: string,
  accountId: string,
  direction: FourMemeDirection,
  referenceId: string
): string {
  return `four-meme:status:${network}:${keyDomainId}:${accountId}:${direction}:${referenceId}`
}

async function withBatchLock<T>(key: string, operation: () => Promise<T>): Promise<T> {
  const previous = locks.get(key) ?? Promise.resolve()
  let release: () => void = () => undefined
  const current = new Promise<void>(resolve => {
    release = resolve
  })
  locks.set(
    key,
    previous.then(() => current)
  )
  await previous
  try {
    return await operation()
  } finally {
    release()
    if (locks.get(key) === current) locks.delete(key)
  }
}

function emptyBatch(): AccountBatch {
  return { nextIndex: 0, records: [], recovered: [] }
}

function parseBatch(value: unknown): AccountBatch {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return emptyBatch()
  const record = value as Partial<AccountBatch>
  return {
    nextIndex:
      typeof record.nextIndex === 'number' && Number.isSafeInteger(record.nextIndex)
        ? record.nextIndex
        : 0,
    records: Array.isArray(record.records) ? record.records.filter(isReceivingRecord) : [],
    recovered: Array.isArray(record.recovered) ? record.recovered.filter(isReceivingRecord) : []
  }
}

function isReceivingRecord(value: unknown): value is FourMemeReceivingRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const record = value as Partial<FourMemeReceivingRecord>
  return (
    typeof record.createdAt === 'number' &&
    typeof record.referenceId === 'string' &&
    typeof record.index === 'number' &&
    typeof record.address === 'string' &&
    typeof record.subAccountId === 'string'
  )
}

export async function readFourMemeBatch(
  network: Network,
  keyDomainId: string,
  accountId: string
): Promise<AccountBatch> {
  const key = batchKey(network, keyDomainId, accountId)
  const stored = await chrome.storage.local.get(key)
  return parseBatch(stored[key])
}

export async function writeFourMemeBatch(
  network: Network,
  keyDomainId: string,
  accountId: string,
  batch: AccountBatch
): Promise<void> {
  await chrome.storage.local.set({ [batchKey(network, keyDomainId, accountId)]: batch })
}

export async function withFourMemeBatchLock<T>(
  network: Network,
  keyDomainId: string,
  accountId: string,
  operation: () => Promise<T>
): Promise<T> {
  return withBatchLock(batchKey(network, keyDomainId, accountId), operation)
}

export async function readFourMemeStatus(
  network: Network,
  keyDomainId: string,
  accountId: string,
  direction: FourMemeDirection,
  referenceId: string
): Promise<FourMemeStatusRecord | null> {
  const key = statusKey(network, keyDomainId, accountId, direction, referenceId)
  const stored = await chrome.storage.local.get(key)
  const value = stored[key]
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const record = value as Partial<FourMemeStatusRecord>
  if (
    typeof record.status !== 'string' ||
    !(FOUR_MEME_STATUSES as readonly string[]).includes(record.status) ||
    typeof record.referenceId !== 'string'
  ) {
    return null
  }
  return Object.freeze({
    status: record.status as FourMemeStatusName,
    referenceId: record.referenceId,
    ...(typeof record.transactionHash === 'string'
      ? { transactionHash: record.transactionHash }
      : {}),
    updatedAt: typeof record.updatedAt === 'number' ? record.updatedAt : 0
  })
}

export async function writeFourMemeStatus(
  network: Network,
  keyDomainId: string,
  accountId: string,
  direction: FourMemeDirection,
  record: Omit<FourMemeStatusRecord, 'updatedAt'>
): Promise<FourMemeStatusRecord> {
  const stored = Object.freeze({ ...record, updatedAt: Date.now() })
  await chrome.storage.local.set({
    [statusKey(network, keyDomainId, accountId, direction, record.referenceId)]: stored
  })
  return stored
}
