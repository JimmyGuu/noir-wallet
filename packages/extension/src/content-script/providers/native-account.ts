import { decodeBase58 } from '../solana-wallet-standard'

const NEAR_ML_DSA_65_PUBLIC_KEY_BYTES = 1952
const NEAR_ML_DSA_65_PUBLIC_KEY_BASE58_CHARACTERS =
  Math.floor((NEAR_ML_DSA_65_PUBLIC_KEY_BYTES * 138) / 100) + 1
export const NEAR_ML_DSA_65_SIGNATURE_BASE64_CHARACTERS = Math.ceil(3309 / 3) * 4

export function readNearPublicKey(publicKey: unknown): string | null {
  if (typeof publicKey !== 'string') return null
  try {
    if (publicKey.startsWith('ml-dsa-65:')) {
      decodeBase58(
        publicKey.slice('ml-dsa-65:'.length),
        NEAR_ML_DSA_65_PUBLIC_KEY_BYTES,
        NEAR_ML_DSA_65_PUBLIC_KEY_BASE58_CHARACTERS
      )
      return publicKey
    }
    if (!publicKey.startsWith('ed25519:') || publicKey.length > 128) return null
    decodeBase58(publicKey.slice('ed25519:'.length), 32)
    return publicKey
  } catch {
    return null
  }
}

export function readNativeConnectResult(
  value: unknown,
  provider: 'Solana'
): { readonly address: string }
export function readNativeConnectResult(
  value: unknown,
  provider: 'NEAR'
): { readonly address: string; readonly publicKey: string }
export function readNativeConnectResult(
  value: unknown,
  provider: 'Solana' | 'NEAR'
): { readonly address: string; readonly publicKey?: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Noir Wallet returned an invalid ${provider} connection.`)
  }
  const keys = Object.keys(value).sort()
  const expectedKeys = provider === 'Solana' ? ['address'] : ['address', 'publicKey']
  if (
    keys.length !== expectedKeys.length ||
    keys.some((key, index) => key !== expectedKeys[index])
  ) {
    throw new Error(`Noir Wallet returned an invalid ${provider} connection.`)
  }
  const address = Reflect.get(value, 'address')
  if (typeof address !== 'string' || address.length === 0 || address.length > 128) {
    throw new Error(`Noir Wallet returned an invalid ${provider} account.`)
  }
  const publicKey = Reflect.get(value, 'publicKey')
  if (provider === 'Solana') {
    decodeBase58(address, 32)
    return Object.freeze({ address })
  }
  const parsedPublicKey = readNearPublicKey(publicKey)
  if (!parsedPublicKey) {
    throw new Error('Noir Wallet returned an invalid NEAR access key.')
  }
  return Object.freeze({ address, publicKey: parsedPublicKey })
}

export function readNativeAccounts(value: unknown, provider: 'Solana' | 'NEAR'): readonly string[] {
  if (!Array.isArray(value) || value.length > 100) {
    throw new Error(`Noir Wallet returned invalid ${provider} accounts.`)
  }
  const accounts = value.map(item => {
    if (typeof item !== 'string' || item.length === 0 || item.length > 128) {
      throw new Error(`Noir Wallet returned an invalid ${provider} account.`)
    }
    if (provider === 'Solana') decodeBase58(item, 32)
    return item
  })
  if (new Set(accounts).size !== accounts.length) {
    throw new Error(`Noir Wallet returned duplicate ${provider} accounts.`)
  }
  return Object.freeze(accounts)
}
