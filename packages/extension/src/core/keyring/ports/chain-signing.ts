import type {
  DeriveBitcoinAddressInput,
  DeriveBitcoinAddressesInput,
  DerivedBitcoinAddress
} from '@/core/chains/bitcoin'
import type { ChainId } from '@/core/chains/domain'
import type { KeyDomainId } from '@/core/keyring/domain'
import type { PreparedSigningCommand } from './signing'

export interface BitcoinAddressDerivationPort {
  readonly deriveAddress: (
    keyDomainId: KeyDomainId,
    input: DeriveBitcoinAddressInput,
    signal?: AbortSignal
  ) => Promise<DerivedBitcoinAddress>
  readonly deriveAddresses?: (
    keyDomainId: KeyDomainId,
    input: DeriveBitcoinAddressesInput,
    signal?: AbortSignal
  ) => Promise<readonly DerivedBitcoinAddress[]>
}

export interface LedgerSigningResume<Payload> {
  readonly accountId: string
  readonly payload: Payload
  readonly prepared: PreparedSigningCommand
}

export interface NearAttachedKeySigningMaterial {
  readonly password: string
  readonly authenticatedVault: Uint8Array
  readonly keyDomainId: string
  readonly accountId: string
  readonly attachmentId: string
}

export type NearSigningPreparePayload =
  | Readonly<{
      kind: 'near-transaction'
      chainId: ChainId
      accountIndex: number
      transaction: Record<string, unknown>
      scheme?: 'ml-dsa-65'
      signingPublicKey?: string
      attachedKey?: NearAttachedKeySigningMaterial
    }>
  | Readonly<{
      kind: 'pea-near-transaction'
      chainId: ChainId
      accountIndex: number
      transaction: Record<string, unknown>
    }>
  | Readonly<{
      kind: 'near-nep413-message'
      chainId: ChainId
      accountIndex: number
      request: Record<string, unknown>
      scheme?: 'ml-dsa-65'
      signingPublicKey?: string
      attachedKey?: NearAttachedKeySigningMaterial
    }>
  | Readonly<{
      kind: 'pea-near-message'
      chainId: ChainId
      accountIndex: number
      request: Record<string, unknown>
    }>

export type NearTransactionSigningPreparePayload = Extract<
  NearSigningPreparePayload,
  { readonly kind: 'near-transaction' }
>

export interface SolanaResolvedAddressLookupTable {
  readonly accountKey: string
  readonly contextSlot: number
  readonly addresses: readonly string[]
}

export interface SolanaTransactionReviewContext {
  readonly messageBase64: string
  readonly feeLamports: string
  readonly feeContextSlot: number
  readonly simulationStatus: 'succeeded' | 'failed'
  readonly simulationUnitsConsumed: string | null
  readonly simulationContextSlot: number
  readonly lookupTables: readonly SolanaResolvedAddressLookupTable[]
}

export type SolanaTransactionSigningPreparePayload = Readonly<{
  kind: 'solana-transaction'
  chainId: ChainId
  accountIndex: number
  transaction: string
  reviewContext?: SolanaTransactionReviewContext
}>
