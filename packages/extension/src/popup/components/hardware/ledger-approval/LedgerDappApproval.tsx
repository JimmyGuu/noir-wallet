import { useEffect, useRef, useState } from 'react'
import { getOwnExtensionSenderContext } from '@/lib/runtime-message-security'
import { Button } from '@/popup/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/popup/components/ui/dialog'
import {
  SigningSummaryReview,
  type SigningSummaryReviewProps
} from '@/popup/components/signing/SigningSummaryReview'
import { useSettingsStore } from '@/store/settings-store'
import {
  initialLedgerApprovalState,
  ledgerApprovalAppName,
  ledgerApprovalView,
  reduceLedgerApproval,
  type LedgerApprovalBlock,
  type LedgerApprovalRead,
  type LedgerApprovalState
} from '@/popup/services/ledger-approval-status'

type LedgerApprovalDevice = typeof import('@/popup/services/ledger-approval-device')

const POLL_MS = 3000

type LedgerTransport = 'usb' | 'bluetooth'

export function LedgerDappApproval({
  review,
  walletId,
  accountId,
  network,
  requestId: approvalRequestId,
  onSigningChange,
  onApprove,
  onReject
}: {
  readonly review: SigningSummaryReviewProps
  readonly walletId: string
  readonly accountId: string
  readonly network: 'mainnet' | 'testnet'
  readonly requestId: string
  readonly onSigningChange?: (signing: boolean) => void
  readonly onApprove: () => Promise<boolean>
  readonly onReject: () => Promise<boolean>
}) {
  const expectedApp = ledgerApprovalAppName(review.summary.schema, network)
  const remembered = useSettingsStore(state => state.ledgerSigningTransportByWallet[walletId])
  const [transport, setTransport] = useState<LedgerTransport>(
    remembered === 'bluetooth' ? 'bluetooth' : 'usb'
  )
  const [state, setState] = useState<LedgerApprovalState>(initialLedgerApprovalState)
  const [sheetBusy, setSheetBusy] = useState(false)
  const [inlineError, setInlineError] = useState<string | null>(null)
  const stateRef = useRef(state)
  const transportRef = useRef(transport)
  const deviceRef =
    useRef<Awaited<ReturnType<LedgerApprovalDevice['probeLedgerApprovalDevice']>>['device']>(
      undefined
    )
  const approvalSent = useRef(false)
  const signingRequestId = useRef<string | null>(null)
  const signingStarted = useRef(false)
  const signingFlight = useRef(false)
  const closing = useRef(false)
  const onApproveRef = useRef(onApprove)
  const onRejectRef = useRef(onReject)
  const onSigningChangeRef = useRef(onSigningChange)
  const lifetime = useRef<AbortController>(new AbortController())
  transportRef.current = transport
  onApproveRef.current = onApprove
  onRejectRef.current = onReject
  onSigningChangeRef.current = onSigningChange

  function dispatch(event: Parameters<typeof reduceLedgerApproval>[1]): LedgerApprovalState {
    const next = reduceLedgerApproval(stateRef.current, event)
    stateRef.current = next
    setState(next)
    return next
  }

  const presentation = ledgerApprovalView(state, 'Confirm')

  useEffect(() => {
    onSigningChangeRef.current?.(state.phase === 'signing')
  }, [state.phase])

  useEffect(() => {
    lifetime.current = new AbortController()
    const listener = (message: unknown, sender: chrome.runtime.MessageSender) => {
      if (getOwnExtensionSenderContext(sender, chrome.runtime.id) !== 'service-worker') return
      if (!message || typeof message !== 'object') return
      const type = Reflect.get(message, 'type')
      if (type === 'LEDGER_INLINE_SIGNING') {
        const signingRequest = Reflect.get(message, 'requestId')
        if (typeof signingRequest !== 'string' || signingRequest.length === 0) return
        signingRequestId.current = signingRequest
        signingStarted.current = true
        void signRequest(signingRequest)
        return
      }
      if (type === 'LEDGER_INLINE_FAILED') {
        const text = Reflect.get(message, 'message')
        setInlineError(
          typeof text === 'string' && text.trim() ? text : 'Ledger signing could not start'
        )
        dispatch({ type: 'approve-cancelled' })
        return
      }
      if (type === 'LEDGER_SIGNING_CANCELLED') {
        const cancelledId = Reflect.get(message, 'requestId')
        if (
          typeof cancelledId === 'string' &&
          signingRequestId.current &&
          cancelledId !== signingRequestId.current
        ) {
          return
        }
        if (closing.current || signingStarted.current) {
          window.close()
          return
        }
        setInlineError('Ledger signing was cancelled. Review this action again.')
        dispatch({ type: 'approve-cancelled' })
      }
    }
    chrome.runtime.onMessage.addListener(listener)
    void readDevice(false).then(result => {
      if (!result || lifetime.current.signal.aborted) return
      dispatch({ type: 'read', cause: 'mount', read: result.read })
    })
    const poll = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      const phase = stateRef.current.phase
      if (phase === 'signing' || phase === 'rechecking') return
      void readDevice(false, { skipWhenBusy: true }).then(result => {
        if (!result || lifetime.current.signal.aborted) return
        if (stateRef.current.phase === 'signing' || stateRef.current.phase === 'rechecking') return
        dispatch({ type: 'read', cause: 'poll', read: result.read })
      })
    }, POLL_MS)
    const hid = (navigator as Navigator & { hid?: EventTarget }).hid
    const onConnect = () => {
      if (stateRef.current.phase !== 'connect') return
      dispatch({ type: 'hid-connect' })
      void readDevice(false).then(result => {
        if (!result || lifetime.current.signal.aborted) return
        dispatch({ type: 'read', cause: 'post-plug', read: result.read })
      })
    }
    const onDisconnect = () => {
      lifetime.current.abort()
      lifetime.current = new AbortController()
      dispatch({ type: 'hid-disconnect' })
    }
    hid?.addEventListener('connect', onConnect)
    hid?.addEventListener('disconnect', onDisconnect)
    return () => {
      window.clearInterval(poll)
      chrome.runtime.onMessage.removeListener(listener)
      hid?.removeEventListener('connect', onConnect)
      hid?.removeEventListener('disconnect', onDisconnect)
      lifetime.current.abort()
    }
    // The listener is registered once, before Confirm sends the approval result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [approvalRequestId, expectedApp])

  async function deviceApi(): Promise<LedgerApprovalDevice> {
    return import('@/popup/services/ledger-approval-device')
  }

  async function readDevice(
    requestChooser: boolean,
    options?: { readonly skipWhenBusy?: boolean }
  ): Promise<{
    readonly read: LedgerApprovalRead
    readonly device?: NonNullable<typeof deviceRef.current>
  } | null> {
    const signal = lifetime.current.signal
    try {
      const api = await deviceApi()
      if (options?.skipWhenBusy && (await api.ledgerApprovalSessionBusy())) return null
      const result = await api.probeLedgerApprovalDevice({
        transport: transportRef.current,
        expectedApp,
        signal,
        requestChooser
      })
      if (signal.aborted) return null
      if (result.device) deviceRef.current = result.device
      if (result.read.status !== 'disconnected' && result.read.status !== 'needs-permission') {
        useSettingsStore.getState().setLedgerSigningTransport(walletId, transportRef.current)
      }
      return result
    } catch {
      return signal.aborted ? null : { read: { status: 'disconnected' } }
    }
  }

  async function signRequest(signingRequest: string): Promise<void> {
    if (signingFlight.current) return
    signingFlight.current = true
    const signal = lifetime.current.signal
    const api = await deviceApi()
    try {
      const result = await api.signLedgerApprovalPayload({
        requestId: signingRequest,
        transport: transportRef.current,
        device: deviceRef.current,
        expectedApp,
        signal
      })
      if (signal.aborted) return
      if ('outcome' in result) {
        dispatch({ type: 'sign', outcome: result.outcome })
        return
      }
      const client = await import('@/popup/services/ledger-signing-client')
      const view = await client.loadLedgerSigningView({ requestId: signingRequest })
      await client.submitLedgerSigningView(view, result.response)
      window.close()
    } catch (error) {
      if (signal.aborted) return
      dispatch({
        type: 'sign',
        outcome: api.ledgerApprovalSignOutcome(error, { reviewedPayload: false, expectedApp })
      })
    } finally {
      signingFlight.current = false
    }
  }

  async function approveAndWait(): Promise<void> {
    dispatch({ type: 'press' })
    const result = await readDevice(false)
    if (!result) {
      dispatch({ type: 'approve-cancelled' })
      return
    }
    const next = dispatch({ type: 'read', cause: 'confirm', read: result.read })
    if (next.phase !== 'signing') return
    // The dApp approval is already accepted. A later Confirm, after the device
    // rejected the payload or the transport dropped, signs that same request again.
    if (approvalSent.current) {
      const signingRequest = signingRequestId.current
      if (!signingRequest) {
        dispatch({ type: 'approve-cancelled' })
        return
      }
      await signRequest(signingRequest)
      return
    }
    const accepted = await onApproveRef.current()
    if (!accepted) {
      dispatch({ type: 'approve-cancelled' })
      return
    }
    approvalSent.current = true
  }

  async function onPrimary(): Promise<void> {
    if (stateRef.current.phase === 'signing' || stateRef.current.phase === 'rechecking') return
    if (stateRef.current.phase === 'ready') {
      await approveAndWait()
      return
    }
    dispatch({ type: 'press' })
  }

  async function continueConnect(): Promise<void> {
    const current = stateRef.current
    const needsChooser = current.phase === 'connect' && current.read.status === 'needs-permission'
    setSheetBusy(true)
    try {
      const result = await readDevice(needsChooser)
      if (!result) return
      dispatch({ type: 'read', cause: 'continue', read: result.read })
    } finally {
      setSheetBusy(false)
    }
  }

  async function retryConnection(): Promise<void> {
    setSheetBusy(true)
    try {
      const result = await readDevice(false)
      if (!result) return
      dispatch({ type: 'read', cause: 'retry', read: result.read })
    } finally {
      setSheetBusy(false)
    }
  }

  async function signAgain(): Promise<void> {
    const signingRequest = signingRequestId.current
    if (!signingRequest) return
    dispatch({ type: 'sign-again' })
    await signRequest(signingRequest)
  }

  async function openExpectedApp(): Promise<void> {
    setSheetBusy(true)
    try {
      const api = await deviceApi()
      const read = await api.openLedgerApprovalApp({
        transport: transportRef.current,
        device: deviceRef.current,
        expectedApp,
        signal: lifetime.current.signal
      })
      if (read.status === 'ready') {
        useSettingsStore.getState().setLedgerSigningTransport(walletId, transportRef.current)
      }
      dispatch({ type: 'read', cause: 'retry', read })
    } finally {
      setSheetBusy(false)
    }
  }

  async function startOver(): Promise<void> {
    const { openHardwareConnectTab } = await import('@/lib/hardware-tab')
    openHardwareConnectTab('ledger', { walletId, accountId })
    const signingRequest = signingRequestId.current
    if (approvalSent.current && signingRequest) {
      closing.current = true
      await chrome.runtime
        .sendMessage({ type: 'CANCEL_LEDGER_SIGNING_REQUEST', requestId: signingRequest })
        .catch(() => {})
      window.close()
      return
    }
    await onRejectRef.current()
  }

  async function reject(): Promise<void> {
    const signingRequest = signingRequestId.current
    if (approvalSent.current && signingRequest) {
      closing.current = true
      await chrome.runtime
        .sendMessage({ type: 'CANCEL_LEDGER_SIGNING_REQUEST', requestId: signingRequest })
        .catch(() => {})
      window.close()
      return
    }
    await onRejectRef.current()
  }

  const notice = inlineError ? (
    <>
      {review.notice}
      <p className="text-sm text-destructive" role="alert">
        {inlineError}
      </p>
    </>
  ) : (
    review.notice
  )

  return (
    <>
      <SigningSummaryReview
        {...review}
        notice={notice}
        isSubmitting={false}
        confirmLabel={presentation.primary === 'connect' ? 'Connect Ledger' : undefined}
        confirmLoading={presentation.loading}
        footerNote={presentation.signing ? 'Review and confirm on your Ledger' : undefined}
        onConfirm={() => void onPrimary()}
        onReject={() => void reject()}
      />
      <LedgerApprovalSheet
        state={state}
        expectedApp={expectedApp}
        transport={transport}
        busy={sheetBusy}
        onContinue={() => void continueConnect()}
        onRetry={() => void retryConnection()}
        onSignAgain={() => void signAgain()}
        onOpenApp={() => void openExpectedApp()}
        onStartOver={() => void startOver()}
        onReject={() => void reject()}
        onToggleTransport={() => setTransport(current => (current === 'usb' ? 'bluetooth' : 'usb'))}
      />
    </>
  )
}

function LedgerApprovalSheet({
  state,
  expectedApp,
  transport,
  busy,
  onContinue,
  onRetry,
  onSignAgain,
  onOpenApp,
  onStartOver,
  onReject,
  onToggleTransport
}: {
  readonly state: LedgerApprovalState
  readonly expectedApp: string
  readonly transport: LedgerTransport
  readonly busy: boolean
  readonly onContinue: () => void
  readonly onRetry: () => void
  readonly onSignAgain: () => void
  readonly onOpenApp: () => void
  readonly onStartOver: () => void
  readonly onReject: () => void
  readonly onToggleTransport: () => void
}) {
  const sheet = state.sheet
  if (!sheet) return null
  const copy = sheetCopy(state, expectedApp, transport)
  const primary =
    sheet === 'connect'
      ? { label: 'Continue', action: onContinue }
      : sheet === 'blind-signing'
        ? { label: 'Reconnect and try again', action: onSignAgain }
        : sheet === 'locked'
          ? { label: 'Reconnect and try again', action: onRetry }
          : blockedPrimary(state.phase === 'blocked' ? state.block : null, expectedApp, {
              onOpenApp,
              onStartOver,
              onRetry
            })
  return (
    <Dialog open onOpenChange={() => {}}>
      <DialogContent
        position="bottom"
        showCloseButton={false}
        onEscapeKeyDown={event => event.preventDefault()}
        onPointerDownOutside={event => event.preventDefault()}
        onInteractOutside={event => event.preventDefault()}
      >
        <DialogTitle>{copy.title}</DialogTitle>
        <DialogDescription>{copy.body}</DialogDescription>
        <div className="flex flex-col gap-2">
          {sheet === 'connect' ? (
            <>
              <Button variant="link" onClick={onStartOver} disabled={busy}>
                Start over
              </Button>
              <Button variant="link" onClick={onToggleTransport} disabled={busy}>
                {transport === 'usb' ? 'Use Bluetooth instead' : 'Use USB instead'}
              </Button>
            </>
          ) : null}
          <Button onClick={primary.action} isLoading={busy}>
            {primary.label}
          </Button>
          <Button variant="ghost" onClick={onReject}>
            Reject
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function sheetCopy(
  state: LedgerApprovalState,
  expectedApp: string,
  transport: LedgerTransport
): { readonly title: string; readonly body: string } {
  if (state.sheet === 'connect') {
    return {
      title: 'Connect your Ledger',
      body:
        transport === 'bluetooth'
          ? 'Turn your Ledger on and keep it nearby. Restart it if it does not appear.'
          : 'Use the cable, try another USB port, or restart the device.'
    }
  }
  if (state.sheet === 'locked') {
    return {
      title: 'Unlock your Ledger',
      body: 'Unlock your Ledger with its PIN, then try again.'
    }
  }
  if (state.sheet === 'blind-signing') {
    return {
      title: 'Turn on blind signing',
      body: `The ${expectedApp} app is open. Turn on blind signing in that app's settings.`
    }
  }
  return blockedCopy(state.phase === 'blocked' ? state.block : null, expectedApp)
}

function blockedCopy(
  block: LedgerApprovalBlock | null,
  expectedApp: string
): { readonly title: string; readonly body: string } {
  switch (block?.kind) {
    case 'wrong-app':
      return {
        title: `Open the ${block.expectedApp} app`,
        body: `Open the ${block.expectedApp} app on your Ledger.`
      }
    case 'app-missing':
      return {
        title: `Install the ${block.expectedApp} app`,
        body: `The ${block.expectedApp} app is not installed. Install it in Ledger Wallet.`
      }
    case 'busy':
      return {
        title: 'Ledger is busy',
        body: 'Quit Ledger Wallet on this computer, then try again.'
      }
    case 'multiple-devices':
      return {
        title: 'One Ledger at a time',
        body: 'Leave one Ledger connected, then try again.'
      }
    case 'account-mismatch':
      return {
        title: 'Wrong Ledger account',
        body: 'This Ledger is not the account being approved.'
      }
    case 'invalid-data':
      return {
        title: 'Ledger rejected the data',
        body: 'The data was rejected, or the Ethereum app needs an update.'
      }
    case 'failed':
      return { title: 'Ledger signing failed', body: block.message }
    default:
      return {
        title: 'Ledger needs attention',
        body: `Open the ${expectedApp} app on your Ledger.`
      }
  }
}

function blockedPrimary(
  block: LedgerApprovalBlock | null,
  expectedApp: string,
  actions: {
    readonly onOpenApp: () => void
    readonly onStartOver: () => void
    readonly onRetry: () => void
  }
): { readonly label: string; readonly action: () => void } {
  if (block?.kind === 'wrong-app') {
    return { label: `Open the ${block.expectedApp || expectedApp} app`, action: actions.onOpenApp }
  }
  if (block?.kind === 'app-missing' || block?.kind === 'account-mismatch') {
    return { label: 'Start over', action: actions.onStartOver }
  }
  return { label: 'Reconnect and try again', action: actions.onRetry }
}
