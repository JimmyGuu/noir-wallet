export async function reportLedgerInlineFailure(
  tabId: number | undefined,
  error: unknown
): Promise<void> {
  if (tabId === undefined || !Number.isSafeInteger(tabId) || tabId < 0) return
  const raw =
    error instanceof Error && error.message ? error.message : 'Ledger signing could not start'
  const message = raw.replace(/\s+/g, ' ').trim().slice(0, 300)
  await chrome.tabs
    .sendMessage(tabId, {
      type: 'LEDGER_INLINE_FAILED',
      message: message || 'Ledger signing could not start'
    })
    .catch(() => {})
}
