import type { HardwareChainCapability } from './hardware-credential'

type HardwareOperations = Readonly<{
  transaction?: boolean
  message?: boolean
  typedData?: 'released' | 'development'
  contract?: 'released' | 'development'
  privateAccount?: boolean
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
    zcash: { transaction: true }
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
    zcash: { transaction: true }
  }
} as const satisfies Record<string, Partial<Record<HardwareChainCapability, HardwareOperations>>>

export type EvmDeviceVendor = {
  [Vendor in keyof typeof adapters]: (typeof adapters)[Vendor] extends { evm: HardwareOperations }
    ? Vendor
    : never
}[keyof typeof adapters]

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
