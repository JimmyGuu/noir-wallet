import type { ActiveEvmPortfolioContext, PeaEvmExecutionAccount } from './index'
import { parseEvmAccountBinding } from './evm-account'
import { resolveIdentity } from './evm-account-identity'
import {
  resolveEvmDeviceIdentity,
  selectEvmDevice
} from '@/infrastructure/keyring/evm-device-adapter'
import type {
  AwaitingExternalSignatureEvmTransfer,
  EvmExternalSignerBinding
} from './evm-pending-transfer-store'
import { serializePreparedEvmUnsignedTransaction } from './evm-signed-transaction'
import type { PreparedEvmTransfer } from './evm-transaction-builder'

export function encodeHardwareTransaction(
  prepared: PreparedEvmTransfer,
  signer: EvmExternalSignerBinding
) {
  return selectEvmDevice(signer).encodeTransaction(
    serializePreparedEvmUnsignedTransaction(prepared),
    Number(prepared.transaction.chainId),
    signer.requestId
  )
}

export function deviceTransaction(pending: AwaitingExternalSignatureEvmTransfer) {
  const { externalSigner, prepared } = pending
  return selectEvmDevice(externalSigner).transactionView(
    serializePreparedEvmUnsignedTransaction(prepared)
  )
}

export function decodeHardwareTransactionSignature(
  pending: AwaitingExternalSignatureEvmTransfer,
  response: string
) {
  const { externalSigner, prepared } = pending
  const { transaction } = prepared
  return selectEvmDevice(externalSigner).decodeTransaction(
    response,
    externalSigner.requestId,
    transaction.type === 'legacy' ? Number(transaction.chainId) : undefined
  )
}

export type EvmTransferExecutionMode = 'main' | 'private'
export interface EvmSigningSources {
  readonly resolveExternalSigner: (
    chainAccount: ActiveEvmPortfolioContext['chainAccount'],
    mode?: EvmTransferExecutionMode
  ) => Promise<Omit<EvmExternalSignerBinding, 'requestId' | 'mode'>>
  readonly resolvePrivateExecutionAccount?: (
    context: ActiveEvmPortfolioContext,
    addressIndex: number
  ) => Promise<PeaEvmExecutionAccount>
}

export function createEvmTransferSigning(sources: EvmSigningSources) {
  async function resolveTransactionExternalSigner(
    context: ActiveEvmPortfolioContext,
    mode: EvmTransferExecutionMode = 'main'
  ) {
    const signer = await resolveEvmDeviceIdentity(context, mode, sources.resolveExternalSigner)
    return {
      ...(mode === 'private' && { mode }),
      vendor: signer.vendor,
      derivationPath: signer.derivationPath,
      ...(signer.masterFingerprintHex === undefined
        ? {}
        : { masterFingerprintHex: signer.masterFingerprintHex }),
      address: signer.address.toLowerCase()
    }
  }

  async function transferSelection(
    context: ActiveEvmPortfolioContext,
    mode: EvmTransferExecutionMode,
    executionAccount?: PeaEvmExecutionAccount
  ) {
    if (context.keyDomainSource.kind !== 'hardware') {
      let selected = executionAccount
      const identity = await resolveIdentity(context, mode, {
        resolvePrivateExecutionAddress: async (_, addressIndex) => {
          const account = await sources.resolvePrivateExecutionAccount?.(context, addressIndex)
          if (!account) return null
          if (account.kind !== 'pea' || account.addressIndex !== addressIndex) {
            throw new Error('Private EVM signer does not match the selected account')
          }
          selected = account
          return account.address
        }
      })
      if (!identity) throw new Error('Confidential address is unavailable for this wallet')
      return { signingMode: 'internal' as const, ...(selected && { executionAccount: selected }) }
    }
    const { chainAccount, keyDomainSource } = context
    if (!keyDomainSource.capabilities.includes('evm')) throw new Error('EVM signing is unavailable')
    const selectedMode = executionAccount ? 'private' : mode
    const externalSigner = await resolveTransactionExternalSigner(context, selectedMode)
    const addressIndex = parseEvmAccountBinding(
      chainAccount,
      chainAccount.scope.chainId
    ).addressIndex
    if (
      executionAccount &&
      (executionAccount.kind !== 'pea' ||
        executionAccount.address.toLowerCase() !== externalSigner.address ||
        executionAccount.addressIndex !== addressIndex)
    )
      throw new Error('Hardware EVM signer does not match the bound account')
    return {
      signingMode: 'external',
      externalSigner,
      ...(selectedMode === 'private' && {
        executionAccount: {
          kind: 'pea' as const,
          address: externalSigner.address,
          addressIndex
        }
      })
    } as const
  }

  function guard(context: ActiveEvmPortfolioContext) {
    if (context.keyDomainSource.kind !== 'hardware') return {}
    if (!context.keyDomainSource.capabilities.includes('evm'))
      throw new Error('The active Wallet is not an EVM-capable hardware Wallet')
    return {
      resolveExternalSigner: (mode: EvmTransferExecutionMode) =>
        resolveTransactionExternalSigner(context, mode)
    }
  }
  return { select: transferSelection, guard }
}
