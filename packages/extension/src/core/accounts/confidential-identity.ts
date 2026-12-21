import type { KeyDomainSource } from '@/core/keyring/domain'
import {
  nearEd25519MessageBlocked,
  type NearMessageKeyFacts
} from '@/core/chains/near/key-capabilities'
import { getHardwareShieldCapabilities } from '@/core/wallet/execution-capability'
import type { NearPrivateExecutionWalletSource } from '@/core/chains/near/execution-capability'

export type ConfidentialPrincipal = 'evm' | 'near'

export type ConfidentialIdentityWalletSource =
  | KeyDomainSource
  | NearPrivateExecutionWalletSource
  | Readonly<{
      kind: 'hardware'
      hardware: Readonly<{
        vendor: string
        capabilities: readonly string[]
      }>
      confidentialPrincipal?: ConfidentialPrincipal
    }>
  | Readonly<{
      kind: 'hardware'
      confidentialPrincipal?: ConfidentialPrincipal
    }>

export type ConfidentialIdentityKind = 'evm' | 'near' | 'unavailable'

export interface ConfidentialIdentityAccount {
  readonly walletSource: ConfidentialIdentityWalletSource
  readonly accountIndex: number
}

export interface ConfidentialIdentity {
  readonly kind: ConfidentialIdentityKind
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
    return Object.freeze({ kind: 'near' })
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
  if (resolved === 'near' && facts && nearEd25519MessageBlocked(facts)) {
    return 'near-key-unsupported'
  }
  return resolved
}
