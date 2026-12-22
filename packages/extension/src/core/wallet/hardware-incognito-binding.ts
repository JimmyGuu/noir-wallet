import { secp256k1 } from '@noble/curves/secp256k1'
import { publicKeyToAddress } from 'viem/accounts'
import {
  HARDWARE_INCOGNITO_SCHEME,
  hardwareIncognitoPath,
  type HardwareIncognitoScheme
} from './hardware-incognito-path'

export interface HardwareIncognitoBinding {
  readonly scheme: HardwareIncognitoScheme
  readonly publicPath: string
  readonly publicAddress: string
  readonly derivationPath: string
  readonly address: string
  readonly publicKey: string
}

function canonicalIncognitoPublicKey(value: unknown): `0x${string}` {
  if (typeof value !== 'string' || !/^0x(?:0[23][\da-fA-F]{64}|04[\da-fA-F]{128})$/.test(value)) {
    throw new Error('Invalid hardware Incognito public key')
  }
  return `0x${secp256k1.ProjectivePoint.fromHex(value.slice(2)).toHex(false)}`
}

export function parseHardwareIncognitoBindings(
  value: unknown,
  accounts: readonly { derivationPath: string; address: string }[]
): readonly HardwareIncognitoBinding[] {
  if (!Array.isArray(value) || !value.length || value.length > accounts.length) {
    throw new Error('Invalid hardware Incognito inventory')
  }
  const paths = new Set<string>()
  const addresses = new Set(accounts.map(account => account.address.toLowerCase()))
  return Object.freeze(
    Array.from(value, item => {
      if (
        !item ||
        typeof item !== 'object' ||
        Array.isArray(item) ||
        !['scheme', 'publicPath', 'publicAddress', 'derivationPath', 'address', 'publicKey'].every(
          key => Object.prototype.hasOwnProperty.call(item, key)
        ) ||
        Object.keys(item).length !== 6 ||
        (item.scheme !== 'hardware-incognito-v1' && item.scheme !== HARDWARE_INCOGNITO_SCHEME) ||
        typeof item.publicAddress !== 'string' ||
        typeof item.address !== 'string' ||
        typeof item.publicPath !== 'string' ||
        hardwareIncognitoPath(item.publicPath, item.scheme) !== item.derivationPath
      )
        throw new Error('Invalid hardware Incognito binding')
      const publicAddress = item.publicAddress.toLowerCase()
      const address = item.address.toLowerCase()
      const publicKey = canonicalIncognitoPublicKey(item.publicKey)
      if (
        accounts.filter(
          account =>
            account.derivationPath === item.publicPath &&
            account.address.toLowerCase() === publicAddress
        ).length !== 1 ||
        publicKeyToAddress(publicKey).toLowerCase() !== address ||
        paths.has(item.publicPath) ||
        addresses.has(address)
      )
        throw new Error('Hardware Incognito binding conflicts with the account export')
      paths.add(item.publicPath)
      addresses.add(address)
      return Object.freeze({
        scheme: item.scheme,
        publicPath: item.publicPath,
        publicAddress,
        derivationPath: item.derivationPath,
        address,
        publicKey
      })
    })
  )
}
