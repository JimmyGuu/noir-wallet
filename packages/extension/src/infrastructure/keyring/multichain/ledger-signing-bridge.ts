import type { ChainId } from '@/core/chains/domain'
import type { KeyDomainId } from '@/core/keyring/domain'
import type { DeviceSigningBinding } from './signing-adapter-common'
import type { PreparedSigningCommand } from '@/core/keyring/ports'

export interface LedgerSigningResume<Payload> {
  readonly accountId: string
  readonly payload: Payload
  readonly prepared: PreparedSigningCommand
}

export interface LedgerSigningAccountBinding {
  readonly accountId: string
  readonly path: string
  readonly publicKey: string
  readonly address: string
}

export interface LedgerSigningBinding extends DeviceSigningBinding {
  readonly scope: {
    readonly keyDomainId: KeyDomainId
    readonly accountId: string
    readonly chainId: ChainId
  }
}

export interface LedgerSigningBridge<Request, Response> {
  readonly resolveAccount: (
    keyDomainId: KeyDomainId,
    chainId: ChainId,
    accountIndex: number
  ) => Promise<LedgerSigningAccountBinding | null>
  readonly requestSignature: (request: Request, binding: LedgerSigningBinding) => Promise<Response>
}

export function sameLedgerAccount(
  left: LedgerSigningAccountBinding,
  right: LedgerSigningAccountBinding | null
): boolean {
  return (
    !!right &&
    left.accountId === right.accountId &&
    left.path === right.path &&
    left.publicKey === right.publicKey &&
    left.address === right.address
  )
}
