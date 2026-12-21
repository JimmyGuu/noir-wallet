import { hexToBytes, type Hex } from 'viem'
import {
  assertEvmMessageSignature,
  type HardwareEvmMessageBinding,
  type HardwareEvmMessageRequest
} from '@/infrastructure/keyring/evm-message-signing'
import { parseSigningSummary } from '@/core/keyring/domain'
import { createEvmPersonalMessageSummary } from '@/core/keyring/domain/evm-personal-message-summary'
import { selectEvmDevice, type EvmDeviceBinding } from '@/infrastructure/keyring/evm-device-adapter'
import type { HardwareEvmSigningContextResolver } from '@/infrastructure/keyring/hardware-evm-signing-context'
import { sha256, utf8Bytes } from '@/infrastructure/keyring/multichain/signing-adapter-common'
import { requestKeystoneEvmSignature } from './keystone-evm-message-signing'
import { ledgerEvmTypedDataSummary } from './ledger-evm-dapp-review'
import { requestLedgerSignature, type LedgerSigningBinding } from './ledger-signing-coordinator'

export type {
  HardwareEvmMessageBinding,
  HardwareEvmMessageRequest
} from '@/infrastructure/keyring/evm-message-signing'

const transports = {
  ledger: requestLedgerSignature,
  keystone: requestKeystoneEvmSignature
}

export function requestBoundEvmSignature(
  vendor: EvmDeviceBinding['vendor'],
  request: Extract<
    import('@/core/keyring/protocol/ledger-signing').LedgerEvmSigningRequest,
    { kind: 'transaction' | 'personal-sign' }
  >,
  binding: LedgerSigningBinding,
  masterFingerprintHex?: string
) {
  const { derivationPath, expectedAddress: address } = request
  return selectEvmDevice({ vendor, derivationPath, address, masterFingerprintHex }).sign(
    request.kind === 'transaction'
      ? { kind: request.kind, unsignedTransactionHex: request.unsignedTransactionHex }
      : { kind: request.kind, messageHex: request.messageHex },
    binding,
    transports
  )
}

export async function requestHardwareEvmTransactionSignature(
  signer: EvmDeviceBinding,
  unsignedTransactionHex: string,
  binding: LedgerSigningBinding
): Promise<string> {
  const { summary, scope } = binding
  if (
    summary.schema !== 'evm.transaction.v1' ||
    summary.review.level === 'blocked' ||
    summary.chainId !== scope.chainId ||
    summary.fields.from.toLowerCase() !== signer.address.toLowerCase()
  ) {
    throw new Error('Hardware transaction does not match the reviewed account')
  }
  const signed = await selectEvmDevice(signer).sign(
    { kind: 'transaction', unsignedTransactionHex },
    binding,
    transports
  )
  return signed.signatureHex
}

function messagePayload(request: HardwareEvmMessageRequest, digestHex: string) {
  const { chainId } = request.chainAccount.scope
  const { expectedAddress } = request
  if (request.kind === 'personal-sign') {
    if (
      request.messageHex.length > 2 + 128 * 1024 ||
      !/^0x(?:[0-9a-fA-F]{2})*$/.test(request.messageHex)
    ) {
      throw new Error('Invalid hardware EVM message')
    }
    const messageHex = request.messageHex as Hex
    const bytes = hexToBytes(messageHex)
    return {
      message: { kind: request.kind, messageHex },
      bytes,
      summary: createEvmPersonalMessageSummary(chainId, expectedAddress, bytes, digestHex)
    }
  }
  if (request.kind !== 'typed-data' || request.typedDataJson.length > 256 * 1024) {
    throw new Error('Invalid hardware EVM typed data')
  }
  const typedData = JSON.parse(request.typedDataJson) as Readonly<Record<string, unknown>>
  if (!typedData || typeof typedData !== 'object' || Array.isArray(typedData)) {
    throw new Error('Invalid hardware EVM typed data')
  }
  return {
    message: { kind: request.kind, typedData },
    bytes: utf8Bytes(request.typedDataJson),
    summary: ledgerEvmTypedDataSummary(chainId, expectedAddress, typedData)
  }
}

export function hardwareEvmMessageSummary(request: HardwareEvmMessageRequest, digestHex: string) {
  return messagePayload(request, digestHex).summary
}

export async function requestHardwareEvmMessageSignature(
  resolver: Pick<HardwareEvmSigningContextResolver, 'resolve'>,
  request: HardwareEvmMessageRequest,
  binding: HardwareEvmMessageBinding
): Promise<{ readonly signatureHex: string }> {
  const { chainAccount, mode, expectedAddress } = request
  const { scope } = chainAccount
  const { signal, expiresAt, validate } = binding
  const checkLive = () => {
    signal?.throwIfAborted()
    if (!Number.isSafeInteger(expiresAt) || Date.now() >= expiresAt) {
      throw new Error('Hardware signing request expired')
    }
  }
  checkLive()
  if (mode !== 'main' && mode !== 'private') throw new Error('Invalid EVM execution mode')
  const { message, bytes, summary } = messagePayload(request, binding.payloadFingerprint.digestHex)
  const reviewed = parseSigningSummary(binding.summary, {
    chainId: scope.chainId,
    family: 'evm',
    operation: 'message'
  })
  const digestHex = await sha256(bytes)
  if (
    binding.payloadFingerprint.algorithm !== 'sha256' ||
    binding.payloadFingerprint.digestHex !== digestHex ||
    JSON.stringify(summary) !== JSON.stringify(reviewed)
  ) {
    throw new Error('Hardware message does not match the review')
  }
  checkLive()
  const signer: EvmDeviceBinding = await resolver.resolve(chainAccount, mode)
  if (signer.address.toLowerCase() !== expectedAddress.toLowerCase()) {
    throw new Error('Hardware account does not match the reviewed signer')
  }
  const approval: LedgerSigningBinding = {
    ...binding,
    scope,
    summary,
    payloadFingerprint: { algorithm: 'sha256', digestHex },
    async validate() {
      checkLive()
      await validate()
      checkLive()
    }
  }
  const { signatureHex } = await selectEvmDevice(signer).sign(message, approval, transports)
  assertEvmMessageSignature(
    message,
    signer.address,
    signatureHex,
    'Hardware signature does not match the reviewed message'
  )
  checkLive()
  const current: EvmDeviceBinding = await resolver.resolve(chainAccount, mode)
  if (
    current.address !== signer.address ||
    current.derivationPath !== signer.derivationPath ||
    current.vendor !== signer.vendor ||
    current.masterFingerprintHex !== signer.masterFingerprintHex ||
    current.publicKey !== signer.publicKey
  ) {
    throw new Error('Hardware signing account changed')
  }
  await approval.validate()
  return Object.freeze({ signatureHex })
}
