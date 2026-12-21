import type { KeystoneMultiAccountsExport } from '@/core/wallet/hardware-wallet-data'

export const INCOGNITO_DEVICE_ROUTE = '/hardware/incognito'
export const INCOGNITO_DEVICE_PORT = 'hardware-incognito:'

export type IncognitoDeviceRequest =
  | Readonly<{
      kind: 'ledger'
      publicPath: string
      publicAddress: string
      incognitoPath: string
    }>
  | Readonly<{ kind: 'keystone' }>

export type IncognitoDeviceView = IncognitoDeviceRequest & { readonly expiresAt: number }

export interface LedgerConfirmedAccount {
  readonly address: string
  readonly publicKey: string
}

export type IncognitoDeviceResponse =
  | { kind: 'ledger'; primary: LedgerConfirmedAccount; incognito: LedgerConfirmedAccount }
  | { kind: 'keystone'; accountExport: KeystoneMultiAccountsExport }
