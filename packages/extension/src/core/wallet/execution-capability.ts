import type { ChainFamily } from '@/core/chains/registry'
import type { HardwareCredentialMetadata, KeyDomainSource } from '@/core/keyring/domain'
import type { KeySource } from '@/types/wallet'
import { isZcashHardwareKeySource } from './hardware-wallet-data'

export type AccountExecutionSource =
  | KeyDomainSource
  | Readonly<{ kind: 'hardware'; hardware?: HardwareCredentialMetadata }>
  | null
  | undefined

type DeviceFacts = Readonly<{ vendor: string; capabilities: readonly string[] }>
type HardwareSource =
  | Extract<KeyDomainSource, { kind: 'hardware' }>
  | Readonly<{
      kind: 'hardware'
      hardware?: DeviceFacts
      confidentialPrincipal?: 'evm' | 'near'
    }>

function hardwareMetadata(source: HardwareSource): DeviceFacts | undefined {
  return 'vendor' in source ? source : source.hardware
}

function supportsAddress(device: DeviceFacts | undefined, family: ChainFamily): boolean {
  if (!Array.isArray(device?.capabilities) || !device.capabilities.includes(family)) return false
  return device.vendor === 'ledger' ? family !== 'tron' : device.vendor === 'keystone'
}

export function hardwareSupportsAddressFamily(
  source: HardwareSource,
  family: ChainFamily
): boolean {
  return supportsAddress(hardwareMetadata(source), family)
}

export function hardwareSupportsChainFamily(source: HardwareSource, family: ChainFamily): boolean {
  const device = hardwareMetadata(source)
  if (!supportsAddress(device, family)) return false
  return (
    device?.vendor === 'ledger' || family === 'zcash' || family === 'bitcoin' || family === 'evm'
  )
}

export function requiresSigningInteraction(source: AccountExecutionSource): boolean {
  return source?.kind === 'hardware'
}

export function getHardwareSigningCapabilities(source: AccountExecutionSource) {
  const device = source?.kind === 'hardware' ? hardwareMetadata(source) : undefined
  const evm = supportsAddress(device, 'evm')
  const zcash = supportsAddress(device, 'zcash')
  const ledger = device?.vendor === 'ledger'
  return Object.freeze({
    evm,
    zcash,
    evmTypedData: evm && ledger,
    nearMessage: ledger && supportsAddress(device, 'near')
  })
}

export function getHardwareShieldCapabilities(
  source: HardwareSource | Readonly<{ kind: 'software' | 'hardware' }>
) {
  const device = 'vendor' in source || 'hardware' in source ? hardwareMetadata(source) : undefined
  const ledger = device?.vendor === 'ledger'
  const principal = 'confidentialPrincipal' in source ? source.confidentialPrincipal : undefined
  return {
    storedPrincipal:
      (!device || ledger) && (principal === 'evm' || principal === 'near') ? principal : undefined,
    near: ledger && supportsAddress(device, 'near'),
    evm: ('hardware' in source || 'firmwareProfile' in source) && supportsAddress(device, 'evm')
  }
}

export function supportsNativeZecViewerAuthorization(source: AccountExecutionSource): boolean {
  const device = getHardwareSigningCapabilities(source)
  return device.zcash && (device.evmTypedData || device.nearMessage)
}

export function getAccountExecutionCapabilities(
  source: AccountExecutionSource,
  legacy?: KeySource
) {
  const vendor = source?.kind === 'hardware' ? hardwareMetadata(source)?.vendor : undefined
  const device = getHardwareSigningCapabilities(source)
  const keySource = isZcashHardwareKeySource(vendor) ? vendor : (source?.kind ?? legacy)
  return Object.freeze({
    interactionRequired: requiresSigningInteraction(source) || isZcashHardwareKeySource(legacy),
    enableNetworks: keySource === 'software',
    preferSelectedNetwork: keySource === 'private-key',
    allowUnsplitBalance: source?.kind === 'private-key' || source?.kind === 'hardware',
    zcash: Object.freeze({
      keySource: keySource === 'hardware' ? undefined : keySource,
      messageSigning: keySource === 'software' || keySource === 'private-key',
      supported: source?.kind === 'software' || device.zcash,
      bonsai: keySource === 'software',
      restrictedDestinations: supportsNativeZecViewerAuthorization(source)
    })
  })
}
