import type {
  LedgerEvmSigningRequest,
  LedgerEvmSigningResponse
} from '@/core/keyring/protocol/ledger-signing'
import {
  resolveIdentity,
  type EvmIdentityContext
} from '@/infrastructure/chains/evm/evm-account-identity'
import { bytesToBase64, hexToBytes } from '@/lib/bytes'
import {
  createKeystoneEthereumLegacySignRequest,
  createKeystoneEthereumSignRequest,
  parseKeystoneEthereumSignatureCborBase64
} from '@/lib/keystone/ethereum-ur'

export interface EvmDeviceBinding {
  readonly vendor: 'keystone' | 'ledger'
  readonly address: string
  readonly derivationPath: string
  readonly masterFingerprintHex?: string
  readonly publicKey?: string
}

export async function resolveEvmDeviceIdentity(
  context: EvmIdentityContext,
  mode: 'main' | 'private',
  resolve: (
    account: EvmIdentityContext['chainAccount'],
    mode: 'main' | 'private'
  ) => Promise<EvmDeviceBinding>
) {
  const { chainAccount, keyDomainSource } = context
  if (keyDomainSource.kind !== 'hardware') throw new Error('Hardware EVM signer is unavailable')
  const signer = await resolve(chainAccount, mode)
  if (
    signer.vendor !== keyDomainSource.vendor ||
    (signer.derivationPath === chainAccount.derivation.path) !== (mode === 'main')
  ) {
    throw new Error('Hardware EVM signer does not match the selected account')
  }
  const identity = await resolveIdentity(context, mode, {
    readHardwarePrivateAddress: async () => signer.address
  })
  if (!identity || identity.identity.value.toLowerCase() !== signer.address.toLowerCase()) {
    throw new Error('Hardware EVM signer does not match the selected account')
  }
  return signer
}

type DevicePayload =
  | { readonly kind: 'transaction'; readonly unsignedTransactionHex: string }
  | { readonly kind: 'personal-sign'; readonly messageHex: string }
  | { readonly kind: 'typed-data'; readonly typedData: Readonly<Record<string, unknown>> }

export type KeystoneEvmSigningRequest = DevicePayload & {
  readonly derivationPath: string
  readonly address: string
  readonly masterFingerprintHex: string
}

interface DeviceTransports<Binding> {
  ledger(request: LedgerEvmSigningRequest, binding: Binding): Promise<LedgerEvmSigningResponse>
  keystone(request: KeystoneEvmSigningRequest, binding: Binding): Promise<LedgerEvmSigningResponse>
}

export interface EvmDeviceTransaction {
  readonly vendor?: 'keystone' | 'ledger'
  readonly ledgerRequest?: Extract<LedgerEvmSigningRequest, { kind: 'transaction' }>
}

interface EvmDeviceAdapter {
  sign<Binding>(
    payload: DevicePayload,
    binding: Binding,
    transports: DeviceTransports<Binding>
  ): Promise<LedgerEvmSigningResponse>
  encodeTransaction(unsignedTransactionHex: string, chainId: number, requestId: string): string
  transactionView(unsignedTransactionHex: string): EvmDeviceTransaction
  decodeTransaction(response: string, requestId: string, legacyChainId?: number): string
}

export function encodeKeystoneTransaction(
  input: Parameters<typeof createKeystoneEthereumSignRequest>[0]
) {
  const legacy = !input.unsignedTransactionHex.startsWith('0x02')
  const { cborBase64 } = legacy
    ? createKeystoneEthereumLegacySignRequest(input)
    : createKeystoneEthereumSignRequest(input)
  return { cborBase64, legacy }
}

export function decodeKeystoneSignature(
  response: string,
  requestId: string,
  kind: DevicePayload['kind'],
  legacyChainId?: number
) {
  const signed = parseKeystoneEthereumSignatureCborBase64(
    response,
    legacyChainId === undefined ? kind : 'legacy-transaction'
  )
  if (signed.requestId !== requestId)
    throw new Error('Keystone signature request ID does not match')
  const body = signed.signatureHex.slice(0, 130)
  const recovery = BigInt(`0x${signed.signatureHex.slice(130)}`)
  const parity =
    legacyChainId !== undefined
      ? recovery - 35n - BigInt(legacyChainId) * 2n
      : recovery >= 27n
        ? recovery - 27n
        : recovery
  if (parity !== 0n && parity !== 1n)
    throw new Error('Keystone signature recovery ID does not match')
  return kind === 'transaction' ? `${body}0${parity}` : `${body}${parity === 0n ? '1b' : '1c'}`
}

export function selectEvmDevice(signer: EvmDeviceBinding): EvmDeviceAdapter {
  const { vendor, derivationPath, address, masterFingerprintHex } = signer
  if (vendor === 'ledger' && masterFingerprintHex === undefined) {
    const identity = { derivationPath, expectedAddress: address }
    return {
      sign: (payload, binding, transports) =>
        transports.ledger({ ...payload, ...identity }, binding),
      encodeTransaction: unsigned => bytesToBase64(hexToBytes(unsigned)),
      transactionView: unsignedTransactionHex => ({
        vendor,
        ledgerRequest: Object.freeze({ kind: 'transaction', ...identity, unsignedTransactionHex })
      }),
      decodeTransaction: response => response
    }
  }
  if (
    vendor !== 'keystone' ||
    !masterFingerprintHex ||
    !/^[0-9a-f]{8}$/.test(masterFingerprintHex)
  ) {
    throw new Error('Missing or unsupported EVM device binding')
  }
  const identity = { derivationPath, address, masterFingerprintHex }
  return {
    sign: (payload, binding, transports) =>
      transports.keystone({ ...payload, ...identity }, binding),
    encodeTransaction: (unsignedTransactionHex, chainId, requestId) =>
      encodeKeystoneTransaction({ ...identity, unsignedTransactionHex, chainId, requestId })
        .cborBase64,
    transactionView: () => ({}),
    decodeTransaction: (response, requestId, legacyChainId) =>
      decodeKeystoneSignature(response, requestId, 'transaction', legacyChainId)
  }
}
