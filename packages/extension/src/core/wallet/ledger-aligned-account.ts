import type {
  LedgerChainFamily,
  LedgerHardwareCredential,
  LedgerPublicAccount
} from './hardware-wallet-data'
import {
  isLedgerDerivationIndex,
  ledgerPageForIndex,
  type LedgerDerivationIndex,
  type LedgerPageNumber
} from './ledger-account-page'
import { evmFollowerSelection, evmSelectionPath } from './evm-ledger-selection'
import { ledgerSolanaDerivationPath, type LedgerDerivationMode } from './ledger-derivation-path'
import { ledgerTemplatePath, type LedgerPathFixed } from './ledger-path-template'
import { getZcashAccountIndexFromPath, getZip32AccountPath } from '@/lib/zcash-derivation'
import type { Network } from '@/types'

export type LedgerPickerConstraint =
  | { readonly kind: 'free' }
  | {
      readonly kind: 'mode-locked'
      readonly mode: LedgerDerivationMode
      readonly fixed?: LedgerPathFixed
    }
  | {
      readonly kind: 'index-locked'
      readonly mode: LedgerDerivationMode
      readonly page: LedgerPageNumber
      readonly pagedIndex: LedgerDerivationIndex
      readonly fixed?: LedgerPathFixed
      readonly derivationPath: string
      readonly notice: string
    }
  | {
      readonly kind: 'evm-field-locked'
      readonly sharedIndex: LedgerDerivationIndex
      readonly notice: string
    }

export type LedgerSharedPath = {
  readonly family: LedgerChainFamily
  readonly derivationPath: string
}

export type LedgerSharedIndexResult =
  | { readonly status: 'none' }
  | { readonly status: 'unreadable' }
  | {
      readonly status: 'aligned'
      readonly sharedIndex: LedgerDerivationIndex
      readonly sourceFamily: LedgerChainFamily
      readonly sourcePath: string
      readonly otherPaths: readonly LedgerSharedPath[]
    }

const CHAIN_NAME: Record<LedgerChainFamily, string> = {
  zcash: 'Zcash',
  bitcoin: 'Bitcoin',
  evm: 'EVM',
  solana: 'Solana',
  near: 'NEAR'
}

const SOLANA_ROOT = "m/44'/501'"
const EVM_LEDGER_LIVE = /^m\/44'\/60'\/(0|[1-9]\d*)'\/0\/0$/
const EVM_STANDARD = /^m\/44'\/60'\/(0|[1-9]\d*)'\/0\/(0|[1-9]\d*)$/
const EVM_LEGACY = /^m\/44'\/60'\/(0|[1-9]\d*)'\/(0|[1-9]\d*)$/
const BITCOIN_MAINNET = /^m\/84'\/0'\/(0|[1-9]\d*)'$/
const BITCOIN_TESTNET = /^m\/84'\/1'\/(0|[1-9]\d*)'$/
const SOLANA_STANDARD = /^m\/44'\/501'\/(0|[1-9]\d*)'\/0'$/
const SOLANA_LEGACY = /^m\/44'\/501'\/(0|[1-9]\d*)'$/
const NEAR_ACCOUNT_SLOT_ZERO = /^m\/44'\/397'\/0'\/0'\/(0|[1-9]\d*)'$/
const NEAR_NOIR = /^m\/44'\/397'\/(0|[1-9]\d*)'\/0'\/1'$/

function derivationIndex(value: number): LedgerDerivationIndex {
  if (!isLedgerDerivationIndex(value)) throw new Error('Invalid Ledger derivation index')
  return value
}

function readableIndex(value: number | null): LedgerDerivationIndex | null {
  if (value === null || !isLedgerDerivationIndex(value)) return null
  return value
}

function matchedIndex(path: string, pattern: RegExp): number | null {
  const match = pattern.exec(path)
  return match ? Number(match[1]) : null
}

function sharedAccountOrIndex(account: number, index: number): number {
  return account === 0 ? index : account
}

function evmSharedIndex(path: string): number | null {
  const live = matchedIndex(path, EVM_LEDGER_LIVE)
  if (live !== null) return live
  const standard = EVM_STANDARD.exec(path)
  if (standard?.[1] !== undefined && standard[2] !== undefined) {
    return sharedAccountOrIndex(Number(standard[1]), Number(standard[2]))
  }
  const legacy = EVM_LEGACY.exec(path)
  if (legacy?.[1] === undefined || legacy[2] === undefined) return null
  return sharedAccountOrIndex(Number(legacy[1]), Number(legacy[2]))
}

function bitcoinSharedIndex(path: string, network: Network): number | null {
  return matchedIndex(path, network === 'mainnet' ? BITCOIN_MAINNET : BITCOIN_TESTNET)
}

function solanaSharedIndex(path: string): number | null {
  if (path === SOLANA_ROOT) return 0
  const standard = matchedIndex(path, SOLANA_STANDARD)
  if (standard !== null) return standard
  return matchedIndex(path, SOLANA_LEGACY)
}

function nearSharedIndex(path: string): number | null {
  const slot = matchedIndex(path, NEAR_ACCOUNT_SLOT_ZERO)
  if (slot !== null) return slot
  return matchedIndex(path, NEAR_NOIR)
}

function sharedIndexOf(
  account: LedgerPublicAccount,
  network: Network
): LedgerDerivationIndex | null {
  switch (account.family) {
    case 'zcash':
      return readableIndex(getZcashAccountIndexFromPath(network, account.derivationPath))
    case 'bitcoin':
      return readableIndex(bitcoinSharedIndex(account.derivationPath, network))
    case 'evm':
      return readableIndex(evmSharedIndex(account.derivationPath))
    case 'solana':
      return readableIndex(solanaSharedIndex(account.derivationPath))
    case 'near':
      return readableIndex(nearSharedIndex(account.derivationPath))
  }
}

function accountsOf(credential: LedgerHardwareCredential): readonly LedgerPublicAccount[] {
  if (credential.schemaVersion === 3) return credential.accountExport.accounts
  const network = credential.accountExport.ufvk.startsWith('uviewtest1') ? 'testnet' : 'mainnet'
  return [
    {
      family: 'zcash',
      accountIndex: 0,
      derivationPath: `m/32'/${network === 'mainnet' ? 133 : 1}'/${credential.accountExport.accountHdIndex}'`,
      network,
      ufvk: credential.accountExport.ufvk,
      accountHdIndex: credential.accountExport.accountHdIndex
    }
  ]
}

function onNetwork(
  account: LedgerPublicAccount,
  logicalAccountIndex: number,
  network: Network
): boolean {
  if (account.accountIndex !== logicalAccountIndex) return false
  return !('network' in account) || account.network === network
}

export function ledgerChooserConstraint(input: {
  readonly family: LedgerChainFamily
  readonly multiChain: boolean
}): Exclude<LedgerPickerConstraint, { readonly kind: 'index-locked' }> {
  if (input.multiChain && input.family === 'solana') {
    return { kind: 'mode-locked', mode: 'standard' }
  }
  return { kind: 'free' }
}

export function readSharedLedgerIndex(input: {
  readonly credential: LedgerHardwareCredential
  readonly logicalAccountIndex: number
  readonly network: Network
}): LedgerSharedIndexResult {
  const accounts = accountsOf(input.credential).filter(account =>
    onNetwork(account, input.logicalAccountIndex, input.network)
  )
  if (accounts.length === 0) return { status: 'none' }
  let source: {
    readonly sharedIndex: LedgerDerivationIndex
    readonly sourceFamily: LedgerChainFamily
    readonly sourcePath: string
  } | null = null
  const otherPaths: LedgerSharedPath[] = []
  for (const account of accounts) {
    const sharedIndex = sharedIndexOf(account, input.network)
    if (sharedIndex === null) continue
    if (!source) {
      source = {
        sharedIndex,
        sourceFamily: account.family,
        sourcePath: account.derivationPath
      }
      continue
    }
    if (sharedIndex !== source.sharedIndex) {
      otherPaths.push({ family: account.family, derivationPath: account.derivationPath })
    }
  }
  if (!source) return { status: 'unreadable' }
  return { status: 'aligned', ...source, otherPaths }
}

function followerPath(
  family: Exclude<LedgerChainFamily, 'evm'>,
  network: Network,
  sharedIndex: LedgerDerivationIndex
): {
  readonly mode: LedgerDerivationMode
  readonly path: string
  readonly fixed?: LedgerPathFixed
} {
  switch (family) {
    case 'zcash':
      return { mode: 'standard', path: getZip32AccountPath(network, sharedIndex) }
    case 'bitcoin':
      return {
        mode: 'standard',
        path: `m/84'/${network === 'mainnet' ? 0 : 1}'/${sharedIndex}'`
      }
    case 'solana':
      return { mode: 'standard', path: ledgerSolanaDerivationPath('standard', sharedIndex) }
    case 'near': {
      const fixed: LedgerPathFixed = { templateId: 'near', account: derivationIndex(0) }
      return { mode: 'standard', path: ledgerTemplatePath(fixed, sharedIndex), fixed }
    }
  }
}

function followerNotice(input: {
  readonly sourceOrigin: 'picked' | 'existing'
  readonly sourceFamily: LedgerChainFamily
  readonly sourcePath: string
  readonly followerFamily: LedgerChainFamily
  readonly derivationPath: string
  readonly otherPaths: readonly LedgerSharedPath[]
}): string {
  const lead =
    input.sourcePath === SOLANA_ROOT
      ? 'This Solana account has no account index. New networks use account 0.'
      : `Use the same Ledger and the same account path as ${
          input.sourceOrigin === 'existing' ? 'the current' : 'the'
        } ${CHAIN_NAME[input.sourceFamily]} address ${input.sourcePath}.`
  const notice = `${lead} Path: ${input.derivationPath}. To import a different path, import a single-chain ${CHAIN_NAME[input.followerFamily]} wallet.`
  if (input.otherPaths.length === 0) return notice
  const listed = input.otherPaths
    .map(path => `${CHAIN_NAME[path.family]} ${path.derivationPath}`)
    .join(', ')
  return `${notice} Other chains on this account use a different index: ${listed}. New networks follow ${input.sourcePath}.`
}

export function ledgerFollowerConstraint(input: {
  readonly family: LedgerChainFamily
  readonly network: Network
  readonly sharedIndex: LedgerDerivationIndex
  readonly sourceFamily: LedgerChainFamily
  readonly sourcePath: string
  readonly sourceOrigin: 'picked' | 'existing'
  readonly otherPaths: readonly LedgerSharedPath[]
}): Exclude<LedgerPickerConstraint, { readonly kind: 'free' } | { readonly kind: 'mode-locked' }> {
  if (input.family === 'evm') {
    const path = evmSelectionPath(evmFollowerSelection('ledger-live', input.sharedIndex))
    return {
      kind: 'evm-field-locked',
      sharedIndex: input.sharedIndex,
      notice: followerNotice({
        sourceOrigin: input.sourceOrigin,
        sourceFamily: input.sourceFamily,
        sourcePath: input.sourcePath,
        followerFamily: input.family,
        derivationPath: path,
        otherPaths: input.otherPaths
      })
    }
  }
  const follower = followerPath(input.family, input.network, input.sharedIndex)
  return {
    kind: 'index-locked',
    mode: follower.mode,
    page: ledgerPageForIndex(input.sharedIndex),
    pagedIndex: input.sharedIndex,
    ...(follower.fixed === undefined ? {} : { fixed: follower.fixed }),
    derivationPath: follower.path,
    notice: followerNotice({
      sourceOrigin: input.sourceOrigin,
      sourceFamily: input.sourceFamily,
      sourcePath: input.sourcePath,
      followerFamily: input.family,
      derivationPath: follower.path,
      otherPaths: input.otherPaths
    })
  }
}
