import type { KeyDomainSource } from '@/core/keyring/domain'
import {
  nearEd25519MessageBlocked,
  type NearMessageKeyFacts
} from '@/core/chains/near/key-capabilities'
import {
  supportsEvmConfidentialShield,
  supportsEvmPrivateExecution
} from '@/core/chains/evm/execution-capability'
import {
  supportsNearPrivateExecution,
  type NearPrivateExecutionWalletSource
} from '@/core/chains/near/execution-capability'

export type LedgerConfidentialPrincipal = 'evm' | 'near'

export type ConfidentialIdentityWalletSource =
  | KeyDomainSource
  | NearPrivateExecutionWalletSource
  | Readonly<{
      kind: 'hardware'
      hardware: Readonly<{
        vendor: string
        capabilities: readonly string[]
      }>
      confidentialPrincipal?: LedgerConfidentialPrincipal
    }>
  | Readonly<{
      kind: 'hardware'
      confidentialPrincipal?: LedgerConfidentialPrincipal
    }>

export type ConfidentialIdentityKind = 'evm' | 'near' | 'near-ledger' | 'unavailable'

export interface ConfidentialIdentityAccount {
  readonly walletSource: ConfidentialIdentityWalletSource
  readonly accountIndex: number
}

export interface ConfidentialIdentity {
  readonly kind: ConfidentialIdentityKind
}

function ledgerCapabilities(source: ConfidentialIdentityWalletSource): readonly string[] | null {
  if (source.kind !== 'hardware') return null
  if ('hardware' in source && source.hardware) {
    return source.hardware.vendor === 'ledger' ? source.hardware.capabilities : null
  }
  if ('vendor' in source && 'capabilities' in source && source.vendor === 'ledger') {
    return source.capabilities
  }
  return null
}

function ledgerVendor(source: ConfidentialIdentityWalletSource): string | null {
  if (source.kind !== 'hardware') return null
  if ('hardware' in source && source.hardware) return source.hardware.vendor
  if ('vendor' in source) return source.vendor
  return null
}

function storedLedgerConfidentialPrincipal(
  source: ConfidentialIdentityWalletSource
): LedgerConfidentialPrincipal | null {
  if (source.kind !== 'hardware') return null
  const vendor = ledgerVendor(source)
  // A stripped hardware source has no vendor. Funding only builds that shape
  // for a Ledger NEAR account, so the stored field is the remaining fact.
  if (vendor !== null && vendor !== 'ledger') return null
  if (!('confidentialPrincipal' in source)) return null
  const principal = source.confidentialPrincipal
  return principal === 'evm' || principal === 'near' ? principal : null
}

export function isNearLedgerAccount(source: ConfidentialIdentityWalletSource): boolean {
  return ledgerCapabilities(source)?.includes('near') === true
}

function principalFromCapabilities(
  capabilities: readonly string[],
  preferNear: boolean
): LedgerConfidentialPrincipal | null {
  if (preferNear) {
    if (capabilities.includes('near')) return 'near'
    if (capabilities.includes('evm')) return 'evm'
    return null
  }
  if (capabilities.includes('evm')) return 'evm'
  if (capabilities.includes('near')) return 'near'
  return null
}

/**
 * Keep a Ledger Confidential principal across create and chain append.
 * `priorCapabilities === null` means create, not append. An already stored
 * principal wins. An append to a wallet that has no stored field freezes
 * today's capability rule before the new chains are written.
 */
export function retainLedgerConfidentialPrincipal(
  existing: LedgerConfidentialPrincipal | null | undefined,
  priorCapabilities: readonly string[] | null,
  incomingCapabilities: readonly string[]
): LedgerConfidentialPrincipal | null {
  if (existing === 'evm' || existing === 'near') return existing
  if (priorCapabilities !== null) {
    const legacy = principalFromCapabilities(priorCapabilities, true)
    if (legacy !== null) return legacy
  }
  return principalFromCapabilities(incomingCapabilities, false)
}

export function resolveConfidentialIdentity(
  account: ConfidentialIdentityAccount | null | undefined
): ConfidentialIdentity {
  if (!account) return Object.freeze({ kind: 'unavailable' })
  const { walletSource, accountIndex } = account
  if (supportsEvmPrivateExecution(walletSource)) {
    return Object.freeze({ kind: 'evm' })
  }
  if (
    supportsNearPrivateExecution(
      walletSource.kind === 'private-key'
        ? {
            kind: 'private-key',
            chainFamily: walletSource.chainFamily,
            accountIndex
          }
        : walletSource
    )
  ) {
    return Object.freeze({ kind: 'near' })
  }
  const storedPrincipal = storedLedgerConfidentialPrincipal(walletSource)
  if (storedPrincipal === 'evm') {
    return Object.freeze({ kind: 'evm' })
  }
  if (storedPrincipal === 'near') {
    return Object.freeze({ kind: 'near-ledger' })
  }
  if (isNearLedgerAccount(walletSource)) {
    return Object.freeze({ kind: 'near-ledger' })
  }
  return Object.freeze({ kind: 'unavailable' })
}

export type ShieldLoginKind = ConfidentialIdentityKind | 'near-key-unsupported'

/**
 * Shield login principal. A mnemonic or imported EVM key keeps the shared EVM
 * account. An imported NEAR key at index 0 keeps that NEAR account. A stored
 * Ledger `confidentialPrincipal` wins over current capabilities. A Ledger with
 * no stored principal still prefers NEAR when that capability is present.
 * EVM-only Ledger and Keystone accounts stay on the EVM personal-sign account.
 * An ML-DSA-only NEAR principal stays visible and cannot start Shield login.
 */
export function resolveShieldLoginKind(
  account: ConfidentialIdentityAccount | null | undefined,
  facts?: NearMessageKeyFacts | null
): ShieldLoginKind {
  if (!account) return 'unavailable'
  const kind = resolveConfidentialIdentity(account).kind
  const resolved =
    kind !== 'unavailable'
      ? kind
      : evmConfidentialShieldFallback(account.walletSource)
        ? 'evm'
        : 'unavailable'
  if (
    (resolved === 'near' || resolved === 'near-ledger') &&
    facts &&
    nearEd25519MessageBlocked(facts)
  ) {
    return 'near-key-unsupported'
  }
  return resolved
}

function evmConfidentialShieldFallback(source: ConfidentialIdentityWalletSource): boolean {
  if (source.kind === 'software' || source.kind === 'private-key') {
    return supportsEvmConfidentialShield(source)
  }
  if (source.kind !== 'hardware') return false
  if ('vendor' in source && 'firmwareProfile' in source && 'capabilities' in source) {
    return supportsEvmConfidentialShield(source)
  }
  if ('hardware' in source && source.hardware && 'capabilities' in source.hardware) {
    const { vendor, capabilities } = source.hardware
    return (vendor === 'ledger' || vendor === 'keystone') && capabilities.includes('evm')
  }
  return false
}
