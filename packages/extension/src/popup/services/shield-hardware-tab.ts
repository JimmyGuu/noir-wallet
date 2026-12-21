import { isSidePanelSurface } from '@/lib/extension-display-mode'

const HARDWARE_SHIELD_SURFACE = 'hardware-shield'
const HARDWARE_WALLET_SURFACE = 'hardware-wallet'

export function isShieldHardwareTab(search: string): boolean {
  return new URLSearchParams(search).get('surface') === HARDWARE_SHIELD_SURFACE
}

export function isPersistentHardwareWalletSurface(search: string): boolean {
  const surface = new URLSearchParams(search).get('surface')
  return surface === HARDWARE_SHIELD_SURFACE || surface === HARDWARE_WALLET_SURFACE
}

export function canHostLedgerWalletSigning(search = window.location.search): boolean {
  return isSidePanelSurface(search) || isPersistentHardwareWalletSurface(search)
}

export function needsShieldHardwareTab(hardware: boolean): boolean {
  const { search } = window.location
  return hardware && !isSidePanelSurface(search) && !isPersistentHardwareWalletSurface(search)
}

export function needsHardwareWalletTab(ledger: boolean): boolean {
  return needsShieldHardwareTab(ledger)
}

export async function openShieldHardwareTab(path: string): Promise<void> {
  await openPersistentHardwareTab(HARDWARE_SHIELD_SURFACE, path)
}

export async function openHardwareWalletTab(path: string): Promise<void> {
  await openPersistentHardwareTab(HARDWARE_WALLET_SURFACE, path)
}

async function openPersistentHardwareTab(surface: string, path: string): Promise<void> {
  const hash = path.startsWith('#') ? path.slice(1) : path
  await chrome.tabs.create({
    url: chrome.runtime.getURL(`index.html?surface=${surface}#${hash}`)
  })
}

export function currentWalletRoute(): string {
  const hash = window.location.hash.slice(1)
  return hash.startsWith('/') ? hash : `/${hash}`
}
