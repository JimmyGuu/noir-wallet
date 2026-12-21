import type { HardwareChainCapability } from './hardware-credential'

type HardwareOperations = Readonly<{
  transaction?: boolean
  message?: boolean
  typedData?: 'released' | 'development'
  contract?: 'released' | 'development'
  privateAccount?: boolean
  transparent?: boolean
  legacyProfile?: string
  pcztFormat?: 'ledger' | 'keystone'
  accountDiscovery?: boolean
}>

const adapters = {
  ledger: {
    evm: {
      transaction: true,
      message: true,
      typedData: 'released',
      contract: 'released',
      privateAccount: true
    },
    near: { transaction: true, message: true },
    solana: { transaction: true },
    bitcoin: { transaction: true, message: true, accountDiscovery: true },
    zcash: { transaction: true, transparent: true, legacyProfile: 'zcash', pcztFormat: 'ledger' }
  },
  keystone: {
    evm: {
      transaction: true,
      message: true,
      typedData: 'development',
      contract: 'development',
      privateAccount: true
    },
    near: {},
    solana: {},
    tron: {},
    bitcoin: { transaction: true },
    zcash: {
      transaction: true,
      transparent: false,
      legacyProfile: 'cypherpunk',
      pcztFormat: 'keystone'
    }
  }
} as const satisfies Record<string, Partial<Record<HardwareChainCapability, HardwareOperations>>>

type DeviceFor<Family extends HardwareChainCapability> = {
  [Vendor in keyof typeof adapters]: (typeof adapters)[Vendor] extends Record<
    Family,
    HardwareOperations
  >
    ? Vendor
    : never
}[keyof typeof adapters]
export type EvmDeviceVendor = DeviceFor<'evm'>
export type ZcashDeviceVendor = DeviceFor<'zcash'>
export function zcashDeviceOperations(vendor: ZcashDeviceVendor) {
  if (!isZcashHardwareKeySource(vendor)) throw new Error('Unsupported Zcash signing device')
  return Object.freeze(adapters[vendor].zcash)
}
export function isZcashHardwareKeySource(value: unknown): value is ZcashDeviceVendor {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(adapters, value) &&
    Object.prototype.hasOwnProperty.call(adapters[value as keyof typeof adapters], 'zcash')
  )
}
export type DeviceFacts = Readonly<{ vendor: string; capabilities: readonly string[] }>

export function hardwareOperations(device: DeviceFacts | undefined, family: string) {
  if (
    !Array.isArray(device?.capabilities) ||
    !device.capabilities.includes(family) ||
    typeof device.vendor !== 'string' ||
    !Object.prototype.hasOwnProperty.call(adapters, device.vendor)
  )
    return undefined
  const chains: Readonly<Record<string, HardwareOperations>> =
    adapters[device.vendor as keyof typeof adapters]
  return Object.prototype.hasOwnProperty.call(chains, family)
    ? Object.freeze(chains[family])
    : undefined
}
