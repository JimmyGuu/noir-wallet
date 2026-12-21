import { parseTransactionId } from '@/core/transactions/domain'
import { openMultichainHardwareSignTab } from '@/lib/hardware-tab'
import { bitcoinWalletClient } from '@/popup/services/bitcoin-wallet-client'
import { evmWalletClient } from '@/popup/services/evm-wallet-client'
import {
  ledgerDurableStepTitle,
  ledgerSigningEvmPresentation
} from '@/popup/services/ledger-signing-step-title'
import { loadLedgerSigningView } from '@/popup/services/ledger-signing-view'
import {
  signDurableLedgerTransfer,
  withLedgerWalletSession
} from '@/popup/services/ledger-wallet-session'
import { useWalletStore } from '@/store/wallet-store'
import {
  currentWalletRoute,
  needsHardwareWalletTab,
  openHardwareWalletTab
} from '@/popup/services/shield-hardware-tab'

export function isLedgerWalletSource(
  source:
    | { readonly kind: string; readonly hardware?: { readonly vendor?: string } }
    | null
    | undefined
): boolean {
  return source?.kind === 'hardware' && source.hardware?.vendor === 'ledger'
}

export class LedgerPopupHandoff extends Error {
  constructor() {
    super('Continue this transfer in the hardware wallet tab.')
    this.name = 'LedgerPopupHandoff'
  }
}

export function isLedgerPopupHandoff(error: unknown): boolean {
  return error instanceof LedgerPopupHandoff
}

export async function handoffLedgerPopupConfirm(ledger: boolean): Promise<boolean> {
  if (!needsHardwareWalletTab(ledger)) return false
  await openHardwareWalletTab(currentWalletRoute())
  return true
}

export async function runInternalLedgerConfirm<T>(
  ledger: boolean,
  run: () => Promise<T>
): Promise<T> {
  if (!ledger) return run()
  return withLedgerWalletSession(run)
}

export async function approveInternalLedgerTransfer<T>(
  ledger: boolean,
  approve: () => Promise<T>
): Promise<T> {
  if (await handoffLedgerPopupConfirm(ledger)) throw new LedgerPopupHandoff()
  return runInternalLedgerConfirm(ledger, approve)
}

export async function completeHardwareExternalSignature(input: {
  readonly family: 'evm' | 'bitcoin'
  readonly transactionId: string
  readonly title: string
  readonly network: string
}): Promise<'signed' | 'handed-off'> {
  const response = await chrome.runtime.sendMessage({
    type: 'GET_HARDWARE_TRANSFER_VENDOR',
    transactionId: input.transactionId,
    family: input.family
  })
  if (typeof response?.error === 'string') throw new Error(response.error)
  if (response?.result !== 'ledger') {
    await openMultichainHardwareSignTab(parseTransactionId(input.transactionId), input.family)
    return 'handed-off'
  }
  const genericTitle = input.title === 'Send' || input.title === 'Approve' || input.title === 'Swap'
  let title = input.title
  if (genericTitle) {
    try {
      const view = await loadLedgerSigningView({
        transactionId: input.transactionId,
        family: input.family
      })
      const networkMode = useWalletStore.getState().currentNetwork
      title = ledgerDurableStepTitle(view.summary, input.title, {
        evmPresentation: ledgerSigningEvmPresentation(
          view.summary.chainId,
          networkMode,
          view.displayTokenMetadata
        )
      })
    } catch {
      title = input.title
    }
  }
  await signDurableLedgerTransfer({
    family: input.family,
    transactionId: input.transactionId,
    title,
    network: input.network
  })
  return 'signed'
}

export async function resumeHardwareExternalSignature(
  family: 'evm' | 'bitcoin',
  transactionId: string
) {
  const parsed = parseTransactionId(transactionId)
  return family === 'evm'
    ? evmWalletClient.resumeTransfer(parsed)
    : bitcoinWalletClient.resumeTransfer(parsed)
}
