import { HDKey } from '@scure/bip32'
import { privateKeyToAccount } from 'viem/accounts'
import type { Hex, TransactionSerializable } from 'viem'

export function fourMemeDerivationPath(accountIndex: number, addressIndex: number): string {
  return `m/44'/60'/${accountIndex}'/1/${addressIndex}`
}

function deriveFourMemePrivateKey(
  seed: Uint8Array,
  accountIndex: number,
  addressIndex: number
): Uint8Array {
  const root = HDKey.fromMasterSeed(seed)
  try {
    const node = root.derive(fourMemeDerivationPath(accountIndex, addressIndex))
    try {
      if (!node.privateKey) throw new Error('Four.meme key derivation failed')
      return node.privateKey.slice()
    } finally {
      node.wipePrivateData()
    }
  } finally {
    root.wipePrivateData()
  }
}

function accountFromSeed(seed: Uint8Array, accountIndex: number, addressIndex: number) {
  const privateKey = deriveFourMemePrivateKey(seed, accountIndex, addressIndex)
  try {
    const hex =
      `0x${[...privateKey].map(byte => byte.toString(16).padStart(2, '0')).join('')}` as Hex
    return privateKeyToAccount(hex)
  } finally {
    privateKey.fill(0)
  }
}

export function deriveFourMemeAddress(
  seed: Uint8Array,
  accountIndex: number,
  addressIndex: number
): string {
  return accountFromSeed(seed, accountIndex, addressIndex).address
}

export async function signFourMemeTransaction(
  seed: Uint8Array,
  accountIndex: number,
  addressIndex: number,
  transaction: TransactionSerializable
): Promise<Hex> {
  const account = accountFromSeed(seed, accountIndex, addressIndex)
  return account.signTransaction(transaction)
}

export async function signFourMemeMessage(
  seed: Uint8Array,
  accountIndex: number,
  addressIndex: number,
  message: string
): Promise<Hex> {
  const account = accountFromSeed(seed, accountIndex, addressIndex)
  return account.signMessage({ message })
}

export async function signFourMemeTypedData(
  seed: Uint8Array,
  accountIndex: number,
  addressIndex: number,
  typedData: Parameters<ReturnType<typeof privateKeyToAccount>['signTypedData']>[0]
): Promise<Hex> {
  const account = accountFromSeed(seed, accountIndex, addressIndex)
  return account.signTypedData(typedData)
}
