import { isSidePanelSurface } from '@/lib/extension-display-mode'
import { getOwnExtensionSenderContext } from '@/lib/runtime-message-security'

export type InternalLedgerHostBinding = {
  readonly hostTabId?: number
  readonly hostDocumentId?: string
}

// Live Chrome side panel MessageSender omits documentId. Bind this stable id so
// later messages from that same panel still match register, submit, and unregister.
const LIVE_SIDE_PANEL_HOST_DOCUMENT_ID = 'side-panel'

const tabHosts = new Set<number>()
const documentHosts = new Set<string>()
const hostStack: InternalLedgerHostBinding[] = []

function senderUrl(sender: chrome.runtime.MessageSender): string {
  return sender.tab?.url ?? sender.url ?? ''
}

function senderSearch(sender: chrome.runtime.MessageSender): string {
  try {
    return new URL(senderUrl(sender)).search
  } catch {
    return ''
  }
}

function sidePanelSenderSearch(sender: chrome.runtime.MessageSender): string {
  try {
    return new URL(sender.url ?? '').search
  } catch {
    return ''
  }
}

function chromeDocumentId(sender: chrome.runtime.MessageSender): string | undefined {
  return typeof sender.documentId === 'string' && sender.documentId.length > 0
    ? sender.documentId
    : undefined
}

function isSidePanelLedgerHostSender(sender: chrome.runtime.MessageSender): boolean {
  return isSidePanelSurface(sidePanelSenderSearch(sender))
}

function sidePanelHostDocumentId(sender: chrome.runtime.MessageSender): string | undefined {
  const documentId = chromeDocumentId(sender)
  if (documentId) return documentId
  if (isSidePanelLedgerHostSender(sender)) return LIVE_SIDE_PANEL_HOST_DOCUMENT_ID
  return undefined
}

export function isPersistentHardwareWalletSender(sender: chrome.runtime.MessageSender): boolean {
  const surface = new URLSearchParams(senderSearch(sender)).get('surface')
  return surface === 'hardware-shield' || surface === 'hardware-wallet'
}

export function canRegisterLedgerWalletHost(sender: chrome.runtime.MessageSender): boolean {
  if (getOwnExtensionSenderContext(sender, chrome.runtime.id) !== 'extension-page') return false
  if (isPersistentHardwareWalletSender(sender) && sender.tab?.id !== undefined) return true
  return isSidePanelLedgerHostSender(sender)
}

export function registerLedgerWalletHost(
  sender: chrome.runtime.MessageSender
): InternalLedgerHostBinding {
  if (!canRegisterLedgerWalletHost(sender)) {
    throw new Error('This wallet surface cannot host Ledger signing')
  }
  if (isPersistentHardwareWalletSender(sender) && sender.tab?.id !== undefined) {
    tabHosts.add(sender.tab.id)
    return { hostTabId: sender.tab.id }
  }
  const hostDocumentId = sidePanelHostDocumentId(sender)
  if (!hostDocumentId) {
    throw new Error('Ledger signing host is unavailable')
  }
  documentHosts.add(hostDocumentId)
  return { hostDocumentId }
}

export function unregisterLedgerWalletHost(sender: chrome.runtime.MessageSender): void {
  if (sender.tab?.id !== undefined) tabHosts.delete(sender.tab.id)
  const documentId = chromeDocumentId(sender)
  if (documentId) {
    documentHosts.delete(documentId)
    return
  }
  if (isSidePanelLedgerHostSender(sender)) {
    documentHosts.delete(LIVE_SIDE_PANEL_HOST_DOCUMENT_ID)
  }
}

export function registeredLedgerWalletHost(
  sender: chrome.runtime.MessageSender
): InternalLedgerHostBinding | null {
  if (sender.tab?.id !== undefined && tabHosts.has(sender.tab.id)) {
    return { hostTabId: sender.tab.id }
  }
  const documentId = chromeDocumentId(sender)
  if (documentId) {
    return documentHosts.has(documentId) ? { hostDocumentId: documentId } : null
  }
  if (isSidePanelLedgerHostSender(sender) && documentHosts.has(LIVE_SIDE_PANEL_HOST_DOCUMENT_ID)) {
    return { hostDocumentId: LIVE_SIDE_PANEL_HOST_DOCUMENT_ID }
  }
  return null
}

export function senderIsRegisteredLedgerWalletHost(sender: chrome.runtime.MessageSender): boolean {
  return registeredLedgerWalletHost(sender) !== null
}

export function currentInternalLedgerHost(): InternalLedgerHostBinding {
  return hostStack.at(-1) ?? {}
}

export async function runWithInternalLedgerHost<T>(
  sender: chrome.runtime.MessageSender,
  operation: () => Promise<T>
): Promise<T> {
  hostStack.push(registeredLedgerWalletHost(sender) ?? {})
  try {
    return await operation()
  } finally {
    hostStack.pop()
  }
}

export function mergeInternalLedgerHost<T extends InternalLedgerHostBinding>(binding: T): T {
  if (binding.hostTabId !== undefined || binding.hostDocumentId !== undefined) return binding
  const host = currentInternalLedgerHost()
  if (host.hostTabId === undefined && host.hostDocumentId === undefined) return binding
  return { ...binding, ...host }
}

export function walletHostDocumentMatches(
  sender: chrome.runtime.MessageSender,
  documentId: string
): boolean {
  const senderDocumentId = chromeDocumentId(sender)
  if (senderDocumentId) {
    return senderDocumentId === documentId && documentHosts.has(documentId)
  }
  return (
    isSidePanelLedgerHostSender(sender) &&
    documentId === LIVE_SIDE_PANEL_HOST_DOCUMENT_ID &&
    documentHosts.has(LIVE_SIDE_PANEL_HOST_DOCUMENT_ID)
  )
}

if (typeof chrome !== 'undefined' && chrome.tabs?.onRemoved) {
  chrome.tabs.onRemoved.addListener(tabId => {
    tabHosts.delete(tabId)
  })
}
