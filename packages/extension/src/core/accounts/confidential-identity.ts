import type { KeyDomainSource } from '@/core/keyring/domain'
import {
  nearEd25519MessageBlocked,
  type NearMessageKeyFacts
} from '@/core/chains/near/key-capabilities'
import { getHardwareShieldCapabilities } from '@/core/wallet/execution-capability'
import type { NearPrivateExecutionWalletSource } from '@/core/chains/near/execution-capability'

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

export function isNearLedgerAccount(source: ConfidentialIdentityWalletSource): boolean {
  return source.kind === 'hardware' && getHardwareShieldCapabilities(source).near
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
  if (
    walletSource.kind === 'software' ||
    (walletSource.kind === 'private-key' && walletSource.chainFamily === 'eip155')
  ) {
    return Object.freeze({ kind: 'evm' })
  }
  if (walletSource.kind === 'private-key') {
    return Object.freeze({
      kind: walletSource.chainFamily === 'near' && accountIndex === 0 ? 'near' : 'unavailable'
    })
  }
  const { storedPrincipal, near } = getHardwareShieldCapabilities(walletSource)
  if (storedPrincipal === 'evm') {
    return Object.freeze({ kind: 'evm' })
  }
  if (storedPrincipal === 'near' || near) {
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
      : account.walletSource.kind === 'hardware' &&
          getHardwareShieldCapabilities(account.walletSource).evm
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
