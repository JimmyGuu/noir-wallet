import { bytesToBase64, hexToBytes } from '@/lib/bytes'
import {
  parseLedgerSigningRequest,
  type LedgerEvmSigningRequest,
  type LedgerBitcoinSigningRequest
} from './ledger-signing'

type TransferRequest = {
  evm: Extract<LedgerEvmSigningRequest, { kind: 'transaction' }>
  bitcoin: Extract<LedgerBitcoinSigningRequest, { kind: 'psbt' }>
}

export interface DeviceTransfer<Family extends keyof TransferRequest> {
  readonly vendor: 'ledger' | 'keystone'
  readonly ledgerRequest?: TransferRequest[Family]
}

export function parseDeviceTransfer<Family extends keyof TransferRequest>(
  family: Family,
  record: Record<string, unknown>,
  chainId: string,
  bytes: string
): DeviceTransfer<Family> {
  const keys = [
    'transactionId',
    'scope',
    'chainId',
    'summary',
    'request',
    'payloadFingerprint',
    'expiresAt'
  ]
  if ('vendor' in record) keys.push('vendor')
  if (record.vendor === 'ledger') keys.push('ledgerRequest')
  if (
    keys.length !== Object.keys(record).length ||
    !keys.every(key => Object.prototype.hasOwnProperty.call(record, key))
  )
    throw new Error('Invalid external signing request')
  if (!('vendor' in record) || record.vendor === 'keystone') return { vendor: 'keystone' }
  if (record.vendor !== 'ledger') throw new Error('Unknown signing device')
  const request = parseLedgerSigningRequest(record.ledgerRequest, chainId)
  if (family === 'evm') {
    if (
      request.kind !== 'transaction' ||
      !/^0x02(?:[0-9a-fA-F]{2})+$/.test(request.unsignedTransactionHex) ||
      bytesToBase64(hexToBytes(request.unsignedTransactionHex)) !== bytes
    )
      throw new Error('Ledger EVM signing request does not match its transaction')
  } else if (
    request.kind !== 'psbt' ||
    request.psbtBase64 !== bytes ||
    !new RegExp(
      '^' + (request.network === 'mainnet' ? 'bc' : 'tb') + '1q[ac-hj-np-z02-9]{38}$'
    ).test(request.expectedAddress)
  )
    throw new Error('Ledger Bitcoin signing request does not match its transaction')
  return { vendor: 'ledger', ledgerRequest: Object.freeze(request) as TransferRequest[Family] }
}
