import { readActiveStorageV2Snapshot } from '@/core/keyring/application/active-storage-v2-snapshot'
import { ShieldProviderError } from '@/core/dapp/shield-provider'
import { IndexedDbStorageV2Repository } from '@/infrastructure/persistence/repositories'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import { useWalletStore } from '@/store/wallet-store'
import {
  createFourMemeBscRpc,
  isEmptyFourMemeAddress,
  readFourMemeNativeBalance,
  readFourMemeZecBalance
} from './bsc'
import { executeFourMemeBuild, parseFourMemeBuild, type FourMemeBuild } from './execute'
import { fourMemeBuildDigest } from './digest'
import { deriveFourMemeReceivingAddress } from './keyring'
import { FOUR_MEME_CHAIN_ID, FOUR_MEME_GAS_BOOTSTRAP_WEI, isFourMemeOrigin } from './origin'
import type { FourMemeParams, FourMemeScope } from './params'
import {
  readFourMemeBatch,
  readFourMemeStatus,
  withFourMemeBatchLock,
  writeFourMemeBatch,
  writeFourMemeStatus,
  type FourMemeDirection,
  type FourMemeReceivingRecord,
  type FourMemeStatusName
} from './store'

const repository = new IndexedDbStorageV2Repository()
const TERMINAL_STATUSES = new Set<FourMemeStatusName>(['completed'])
const approvedSessions = new Map<string, number>()

export type { FourMemeParams, FourMemeScope }
export {
  hasFourMemeExecutionScope,
  isFourMemeQueryMethod,
  parseFourMemeParams,
  readFourMemeExecution,
  readFourMemeQuery
} from './params'

function requireMainnet(): void {
  if (DEFAULT_NETWORK !== 'mainnet') {
    throw new ShieldProviderError(4200, 'four.meme Shield is available only in Mainnet Mode.')
  }
}

function requireOrigin(origin: string): void {
  if (!isFourMemeOrigin(origin)) {
    throw new ShieldProviderError(4100, 'This site is not authorized for four.meme Shield.')
  }
}

async function requireSoftwareAccount(scope: FourMemeScope): Promise<number> {
  const snapshot = await readActiveStorageV2Snapshot(repository)
  const keyDomain = snapshot?.keyDomains.find(item => item.id === scope.keyDomainId)
  const account = snapshot?.accounts.find(
    item => item.id === scope.accountId && item.keyDomainId === scope.keyDomainId
  )
  if (!keyDomain || keyDomain.source.kind !== 'software' || !account) {
    throw new ShieldProviderError(4100, 'Shield requires an unlocked software EVM account.')
  }
  return account.accountIndex
}

function publicReceiving(record: FourMemeReceivingRecord, referenceId: string) {
  return Object.freeze({
    address: record.address,
    subAccountId: record.subAccountId,
    chain: FOUR_MEME_CHAIN_ID,
    referenceId
  })
}

async function persistStatus(
  scope: FourMemeScope,
  direction: FourMemeDirection,
  record: { status: FourMemeStatusName; referenceId: string; transactionHash?: string }
): Promise<void> {
  const stored = await readFourMemeStatus(
    scope.network,
    scope.keyDomainId,
    scope.accountId,
    direction,
    record.referenceId
  )
  if (stored && TERMINAL_STATUSES.has(stored.status) && stored.status !== record.status) {
    return
  }
  await writeFourMemeStatus(scope.network, scope.keyDomainId, scope.accountId, direction, record)
}

async function recoverVisibleAddresses(scope: FourMemeScope, accountIndex: number): Promise<void> {
  const rpc = createFourMemeBscRpc()
  const batch = await readFourMemeBatch(scope.network, scope.keyDomainId, scope.accountId)
  if (batch.records.length > 0 || batch.recovered.length > 0) return
  const recovered: FourMemeReceivingRecord[] = []
  let empty = 0
  for (let index = 0; empty < 20; index += 1) {
    const address = await deriveFourMemeReceivingAddress({
      keyDomainId: scope.keyDomainId,
      accountIndex,
      addressIndex: index
    })
    if (await isEmptyFourMemeAddress(rpc, address)) {
      empty += 1
      continue
    }
    empty = 0
    recovered.push({
      createdAt: Date.now(),
      referenceId: '',
      index,
      address,
      subAccountId: `fourmeme:${accountIndex}:${index}`
    })
  }
  if (recovered.length === 0) return
  await writeFourMemeBatch(scope.network, scope.keyDomainId, scope.accountId, {
    nextIndex: recovered[recovered.length - 1]!.index + 1,
    records: [],
    recovered
  })
}

export async function getFourMemeReceivingAddress(input: {
  readonly origin: string
  readonly scope: FourMemeScope
  readonly fourMeme: FourMemeParams
}): Promise<ReturnType<typeof publicReceiving>> {
  requireMainnet()
  requireOrigin(input.origin)
  const accountIndex = await requireSoftwareAccount(input.scope)
  return withFourMemeBatchLock(
    input.scope.network,
    input.scope.keyDomainId,
    input.scope.accountId,
    async () => {
      await recoverVisibleAddresses(input.scope, accountIndex)
      const batch = await readFourMemeBatch(
        input.scope.network,
        input.scope.keyDomainId,
        input.scope.accountId
      )
      const existing = batch.records.find(
        record => record.referenceId === input.fourMeme.referenceId
      )
      if (existing) {
        const address = await deriveFourMemeReceivingAddress({
          keyDomainId: input.scope.keyDomainId,
          accountIndex,
          addressIndex: existing.index
        })
        return publicReceiving({ ...existing, address }, input.fourMeme.referenceId)
      }
      const index = batch.nextIndex
      const address = await deriveFourMemeReceivingAddress({
        keyDomainId: input.scope.keyDomainId,
        accountIndex,
        addressIndex: index
      })
      const record: FourMemeReceivingRecord = {
        createdAt: Date.now(),
        referenceId: input.fourMeme.referenceId,
        index,
        address,
        subAccountId: `fourmeme:${accountIndex}:${index}`
      }
      await writeFourMemeBatch(
        input.scope.network,
        input.scope.keyDomainId,
        input.scope.accountId,
        {
          nextIndex: index + 1,
          records: [...batch.records, record],
          recovered: batch.recovered
        }
      )
      return publicReceiving(record, input.fourMeme.referenceId)
    }
  )
}

export async function getFourMemeBalance(input: {
  readonly origin: string
  readonly scope: FourMemeScope
  readonly fourMeme: FourMemeParams
}) {
  const receiving = await getFourMemeReceivingAddress(input)
  const balance = await readFourMemeZecBalance(createFourMemeBscRpc(), receiving.address)
  const stored = await readFourMemeStatus(
    input.scope.network,
    input.scope.keyDomainId,
    input.scope.accountId,
    'shield',
    input.fourMeme.referenceId
  )
  if (
    balance.raw === '0' &&
    (!stored || stored.status === 'awaiting-deposit' || stored.status === 'ready-to-shield')
  ) {
    await persistStatus(input.scope, 'shield', {
      status: 'awaiting-deposit',
      referenceId: input.fourMeme.referenceId
    })
  }
  return Object.freeze({
    amount: balance.amount,
    ...(balance.depositStatus ? { depositStatus: balance.depositStatus } : {}),
    ...(balance.transactionHash ? { transactionHash: balance.transactionHash } : {})
  })
}

async function refreshFourMemeStatus(input: {
  readonly origin: string
  readonly scope: FourMemeScope
  readonly direction: FourMemeDirection
  readonly params: FourMemeParams
  readonly stored: { status: FourMemeStatusName; transactionHash?: string }
}): Promise<FourMemeStatusName> {
  if (TERMINAL_STATUSES.has(input.stored.status) || input.stored.status === 'failed') {
    return input.stored.status
  }
  if (
    input.stored.status !== 'bridging' &&
    input.stored.status !== 'confirming' &&
    input.stored.status !== 'confidential-processing'
  ) {
    return input.stored.status
  }
  const receiving = await getFourMemeReceivingAddress({
    origin: input.origin,
    scope: input.scope,
    fourMeme: input.params
  })
  const balance = await readFourMemeZecBalance(createFourMemeBscRpc(), receiving.address)
  if (input.direction === 'shield' && balance.raw === '0' && input.stored.transactionHash) {
    await persistStatus(input.scope, 'shield', {
      status: 'completed',
      referenceId: input.params.referenceId,
      transactionHash: input.stored.transactionHash
    })
    return 'completed'
  }
  if (input.direction === 'unshield' && balance.raw !== '0') {
    await persistStatus(input.scope, 'unshield', {
      status: 'completed',
      referenceId: input.params.referenceId,
      ...(input.stored.transactionHash ? { transactionHash: input.stored.transactionHash } : {}),
      ...(balance.transactionHash ? { transactionHash: balance.transactionHash } : {})
    })
    return 'completed'
  }
  return input.stored.status
}

export async function getFourMemeShieldStatus(input: {
  readonly origin: string
  readonly scope: FourMemeScope
  readonly direction: FourMemeDirection
  readonly params: FourMemeParams
}) {
  requireMainnet()
  requireOrigin(input.origin)
  await requireSoftwareAccount(input.scope)
  const stored = await readFourMemeStatus(
    input.scope.network,
    input.scope.keyDomainId,
    input.scope.accountId,
    input.direction,
    input.params.referenceId
  )
  if (stored) {
    const status = await refreshFourMemeStatus({ ...input, stored })
    const latest = await readFourMemeStatus(
      input.scope.network,
      input.scope.keyDomainId,
      input.scope.accountId,
      input.direction,
      input.params.referenceId
    )
    return Object.freeze({
      status,
      referenceId: input.params.referenceId,
      ...(latest?.transactionHash ? { transactionHash: latest.transactionHash } : {})
    })
  }
  if (input.direction === 'unshield') {
    return Object.freeze({ status: 'ready-to-shield', referenceId: input.params.referenceId })
  }
  const receiving = await getFourMemeReceivingAddress({
    origin: input.origin,
    scope: input.scope,
    fourMeme: input.params
  })
  const balance = await readFourMemeZecBalance(createFourMemeBscRpc(), receiving.address)
  const status = balance.raw === '0' ? 'awaiting-deposit' : 'ready-to-shield'
  await persistStatus(input.scope, 'shield', {
    status,
    referenceId: input.params.referenceId,
    ...(balance.transactionHash ? { transactionHash: balance.transactionHash } : {})
  })
  return Object.freeze({
    status,
    referenceId: input.params.referenceId,
    ...(balance.transactionHash ? { transactionHash: balance.transactionHash } : {})
  })
}

async function readShieldedAddress(scope: FourMemeScope): Promise<string> {
  const account = useWalletStore.getState().getAccount(scope.keyDomainId, scope.accountId)
  const shielded = account?.addresses?.shielded
  if (typeof shielded !== 'string' || shielded.length === 0) {
    throw new ShieldProviderError(4100, 'The current account has no Shielded address.')
  }
  return shielded
}

function parseReview(value: unknown): Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ShieldProviderError(-32602, 'Shield review is invalid.')
  }
  const record = value as Record<string, unknown>
  const review: Record<string, string> = {}
  for (const key of [
    'estimatedReceived',
    'estimatedTime',
    'totalFee',
    'requiresMcaSetup',
    'requiresGasBootstrap',
    'expiresAt'
  ]) {
    const field = record[key]
    if (typeof field === 'string' || typeof field === 'number' || typeof field === 'boolean') {
      review[key] = String(field)
    }
  }
  if (!review.estimatedReceived || !review.estimatedTime || !review.totalFee || !review.expiresAt) {
    throw new ShieldProviderError(-32602, 'Shield review is invalid.')
  }
  return review
}

function approvalSessionKey(input: {
  origin: string
  scope: FourMemeScope
  direction: FourMemeDirection
  referenceId: string
  amount: string
  from: string
  to: string
}): string {
  return [
    input.origin,
    input.scope.network,
    input.scope.keyDomainId,
    input.scope.accountId,
    input.direction,
    input.referenceId,
    input.amount,
    input.from.toLowerCase(),
    input.to.toLowerCase()
  ].join(':')
}

export async function executeFourMemeShield(input: {
  readonly origin: string
  readonly scope: FourMemeScope
  readonly direction: FourMemeDirection
  readonly amount: string
  readonly params: FourMemeParams
  readonly quoteId: string
  readonly build: unknown
  readonly review: unknown
  readonly requestApproval?: (
    action: 'shieldReceive' | 'shieldTransfer',
    summary: Readonly<Record<string, string>>
  ) => Promise<boolean>
  readonly verifySite: () => Promise<void>
}) {
  requireMainnet()
  requireOrigin(input.origin)
  const accountIndex = await requireSoftwareAccount(input.scope)
  const receiving = await getFourMemeReceivingAddress({
    origin: input.origin,
    scope: input.scope,
    fourMeme: input.params
  })
  const shielded = await readShieldedAddress(input.scope)
  let build: FourMemeBuild
  try {
    build = parseFourMemeBuild(input.build)
  } catch {
    throw new ShieldProviderError(-32602, 'Shield build is invalid.')
  }
  if (
    build.quoteId !== input.quoteId ||
    build.direction !== input.direction ||
    build.referenceId !== input.params.referenceId ||
    build.amount !== input.amount
  ) {
    throw new ShieldProviderError(-32602, 'Shield build does not match the request.')
  }
  const { digest: _digest, ...unsigned } = build
  if (fourMemeBuildDigest(unsigned) !== build.digest) {
    throw new ShieldProviderError(-32602, 'Shield build digest does not match.')
  }
  const review = parseReview(input.review)
  if (Number(review.expiresAt) <= Date.now()) {
    throw new ShieldProviderError(-32602, 'Shield quote has expired.')
  }
  const rpc = createFourMemeBscRpc()
  if (input.direction === 'shield') {
    const balance = await readFourMemeZecBalance(rpc, receiving.address)
    if (BigInt(balance.raw) <= 0n) {
      await persistStatus(input.scope, 'shield', {
        status: 'awaiting-deposit',
        referenceId: input.params.referenceId
      })
      throw new ShieldProviderError(-32602, 'Shield amount exceeds the receiving address balance.')
    }
  }
  const native = await readFourMemeNativeBalance(rpc, receiving.address)
  const gasSource = native >= FOUR_MEME_GAS_BOOTSTRAP_WEI ? 'BNB' : 'Noir Gas Station'
  const from = input.direction === 'shield' ? receiving.address : shielded
  const to = input.direction === 'shield' ? shielded : receiving.address
  const stored = await readFourMemeStatus(
    input.scope.network,
    input.scope.keyDomainId,
    input.scope.accountId,
    input.direction,
    input.params.referenceId
  )
  if (stored?.status === 'completed' && stored.transactionHash) {
    return Object.freeze({
      id: `${input.direction}:${input.params.referenceId}`,
      status: 'completed',
      referenceId: input.params.referenceId,
      transactionHash: stored.transactionHash
    })
  }
  if (stored?.transactionHash && (stored.status === 'confirming' || stored.status === 'bridging')) {
    return Object.freeze({
      id: `${input.direction}:${input.params.referenceId}`,
      status: stored.status,
      referenceId: input.params.referenceId,
      transactionHash: stored.transactionHash
    })
  }
  const sessionKey = approvalSessionKey({
    origin: input.origin,
    scope: input.scope,
    direction: input.direction,
    referenceId: input.params.referenceId,
    amount: input.amount,
    from,
    to
  })
  const approvedUntil = approvedSessions.get(sessionKey) ?? 0
  if (approvedUntil <= Date.now()) {
    await persistStatus(input.scope, input.direction, {
      status: 'awaiting-approval',
      referenceId: input.params.referenceId
    })
    if (!input.requestApproval) {
      throw new ShieldProviderError(4900, 'Shield approval is unavailable.')
    }
    const approved = await input.requestApproval(
      input.direction === 'shield' ? 'shieldReceive' : 'shieldTransfer',
      Object.freeze({
        layer: 'four-meme',
        amount: input.amount,
        symbol: 'ZEC',
        chainName: 'BNB Chain',
        sourceAddress: from,
        destinationAddress: to,
        destinationChainName: input.direction === 'shield' ? 'Zcash' : 'BNB Chain',
        expectedReceive: review.estimatedReceived,
        expectedSymbol: 'ZEC',
        estimatedTime: review.estimatedTime,
        totalFee: review.totalFee,
        privacyMode: 'Privacy Mode',
        gasSource,
        requestedBy: 'four.meme',
        requiresMcaSetup: review.requiresMcaSetup ?? 'false',
        expiresAt: review.expiresAt
      })
    )
    if (!approved) {
      await persistStatus(input.scope, input.direction, {
        status: 'rejected',
        referenceId: input.params.referenceId
      })
      throw new ShieldProviderError(4001, 'The Shield request was rejected.')
    }
    approvedSessions.set(sessionKey, Number(review.expiresAt))
  }
  await input.verifySite()
  if (Number(review.expiresAt) <= Date.now()) {
    throw new ShieldProviderError(-32602, 'Shield quote has expired.')
  }
  try {
    await persistStatus(input.scope, input.direction, {
      status: build.mca?.required ? 'setting-up-account' : 'bridging',
      referenceId: input.params.referenceId
    })
    const batch = await readFourMemeBatch(
      input.scope.network,
      input.scope.keyDomainId,
      input.scope.accountId
    )
    const record = batch.records.find(item => item.referenceId === input.params.referenceId)
    if (!record) throw new ShieldProviderError(-32602, 'Shield receiving address is unavailable.')
    const executed = await executeFourMemeBuild({
      build,
      network: input.scope.network,
      keyDomainId: input.scope.keyDomainId,
      accountId: input.scope.accountId,
      accountIndex,
      addressIndex: record.index,
      receivingAddress: receiving.address,
      shieldedAddress: shielded,
      onStatus: async status => {
        await persistStatus(input.scope, input.direction, {
          status,
          referenceId: input.params.referenceId
        })
      }
    })
    const status = executed.transactionHash ? 'confirming' : 'bridging'
    await persistStatus(input.scope, input.direction, {
      status,
      referenceId: input.params.referenceId,
      ...(executed.transactionHash ? { transactionHash: executed.transactionHash } : {})
    })
    return Object.freeze({
      id: `${input.direction}:${input.params.referenceId}`,
      status,
      referenceId: input.params.referenceId,
      ...(executed.transactionHash ? { transactionHash: executed.transactionHash } : {})
    })
  } catch (error) {
    if (error instanceof ShieldProviderError) throw error
    const message = error instanceof Error ? error.message : ''
    const status = /Gas Station balance is unavailable/i.test(message) ? 'awaiting-gas' : 'failed'
    await persistStatus(input.scope, input.direction, {
      status,
      referenceId: input.params.referenceId
    })
    throw error
  }
}

export type { FourMemeBuild }
