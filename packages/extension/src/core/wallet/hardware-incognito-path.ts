import { validateLedgerEvmDerivationPath } from './ledger-derivation-path'
import { evmPathFields } from './evm-ledger-selection'

export const HARDWARE_INCOGNITO_SCHEME = 'hardware-incognito-v2'
export type HardwareIncognitoScheme = 'hardware-incognito-v1' | typeof HARDWARE_INCOGNITO_SCHEME
const ACCOUNT_OFFSET = 1_000_000

export function assertDiscoverableEvmPath(path: string): void {
  const account = Number(validateLedgerEvmDerivationPath(path).split('/')[3].slice(0, -1))
  if (account >= ACCOUNT_OFFSET && account < 2 * ACCOUNT_OFFSET) {
    throw new Error('This EVM account index is reserved for Incognito')
  }
}

export function hardwareIncognitoPath(
  publicPath: string,
  scheme: HardwareIncognitoScheme = HARDWARE_INCOGNITO_SCHEME
): string {
  const parts = validateLedgerEvmDerivationPath(publicPath).split('/')
  if (scheme === 'hardware-incognito-v1') {
    if (parts.length === 5) parts.splice(4, 0, '2')
    else parts[4] = '1'
    return parts.join('/')
  }
  const account = Number(parts[3].slice(0, -1))
  if (account >= ACCOUNT_OFFSET) throw new Error('EVM account exceeds the Incognito index range')
  parts[3] = `${account + ACCOUNT_OFFSET}'`
  return parts.join('/')
}

export function isIncognitoLegacyPath(path: string): boolean {
  const fields = evmPathFields(path)
  return !!fields?.legacy && fields.account >= ACCOUNT_OFFSET && fields.account < 2 * ACCOUNT_OFFSET
}
