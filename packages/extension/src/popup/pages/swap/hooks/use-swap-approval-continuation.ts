import { useEffect, useRef } from 'react'
import {
  readSwapPageRefs,
  readSwapPageState,
  setSwapPageState
} from '@/popup/pages/swap/swap-page-store'
import type { SwapApprovalContinuation } from '@/services/swap/types/continuation'
import { parseAccountId } from '@/core/accounts/domain'
import { parseKeyDomainId } from '@/core/keyring/domain'
import { IndexedDbTransactionRepository } from '@/infrastructure/persistence/repositories'
import {
  waitForHardwareSignSurfaceEnd,
  type PendingHardwareSignSurface
} from '@/lib/hardware/sign-launcher'
import { evmWalletClient } from '@/popup/services/evm-wallet-client'
import { isRetryableSwapRead } from '@/popup/pages/swap/client/rhea'
import {
  continueSubmittedSwapApproval,
  getSubmittedSwapApprovalChainId,
  hasSubmittedSwapApprovalAllowance,
  readSubmittedSwapApprovalStatus,
  reconcileLedgerSwapApproval,
  swapApprovalContinuationClient,
  type SubmittedSwapApproval as RecordedSwapApproval,
  type SwapApprovalIntent,
  type SwapApprovalReview
} from '@/popup/pages/swap/client/approval-continuation-client'

export interface SubmittedSwapApproval extends RecordedSwapApproval {
  readonly signer?: PendingHardwareSignSurface
}

export function useSwapApprovalContinuation({
  approval,
  continuation,
  onError,
  onApprovalSubmitted,
  onReady
}: {
  readonly approval: SubmittedSwapApproval | null
  readonly continuation: SwapApprovalContinuation | undefined
  readonly onError: (error: string | null) => void
  readonly onApprovalSubmitted: (approval: SubmittedSwapApproval) => void
  readonly onReady: (result: SwapApprovalReview) => void
}) {
  const page = readSwapPageState()
  const phase = page.viewStep
  const walletId = page.effectiveWalletId
  const accountId = page.effectiveAccountId
  const quote = page.quoteResult
  const quoteKey = page.liveQuoteKey
  const requestKey = page.liveQuoteRequest?.key
  const intent: SwapApprovalIntent = {
    sourceAssetId: page.swap?.tokenIn?.assetId,
    destinationAssetId: page.swap?.tokenOut?.assetId,
    amountIn: page.swap?.amountIn ?? '',
    recipientAddress: page.resolvedRecipientAddress,
    sourceMode: page.executionSourceMode,
    destinationMode: page.destinationMode
  }
  const onPreparing = (isPreparingReview: boolean) => setSwapPageState({ isPreparingReview })
  const { preparingReview: preparing, quoteRequestSequence: sequence } = readSwapPageRefs()
  const completedApprovalId = useRef<string | null>(null)
  const chainId = getSubmittedSwapApprovalChainId(approval)

  const continueAfterApproval = async (automatic = false) => {
    if (!approval || !chainId || !requestKey || preparing.current) return
    preparing.current = true
    onPreparing(true)
    onError(null)
    const requestSequence = ++sequence.current
    try {
      const result = await continueSubmittedSwapApproval({
        approval,
        chainId,
        continuation,
        intent,
        requestKey,
        quote,
        quoteKey
      })
      if (requestSequence !== sequence.current) return
      if (result === 'pending') return result
      if (continuation) completedApprovalId.current = continuation.transactionId
      onReady(result)
    } catch (error) {
      if (requestSequence !== sequence.current) return
      console.error(error)
      if (automatic && isRetryableSwapRead(error)) return 'pending'
      onError('Check the swap details before continuing.')
    } finally {
      preparing.current = false
      onPreparing(false)
    }
  }

  const continueRef = useRef(continueAfterApproval)
  continueRef.current = continueAfterApproval

  useEffect(() => {
    if (phase !== 'approval-pending' || !approval || !walletId || !accountId || !chainId) return
    const { id: transactionId, scope } = approval.graph.root
    if (
      scope.keyDomainId !== parseKeyDomainId(walletId) ||
      scope.accountId !== parseAccountId(accountId)
    ) {
      return
    }
    let active = true
    let timer: number | undefined
    const repository = new IndexedDbTransactionRepository()
    const readGraph = () => repository.get(scope, transactionId)
    const signerWait = new AbortController()
    let signerEnd: 'closed' | 'navigated' | 'expired' | undefined
    if (approval.signer) {
      void waitForHardwareSignSurfaceEnd(approval.signer, signerWait.signal).then(reason => {
        if (reason !== 'aborted') signerEnd = reason
      })
    }
    const poll = async () => {
      if (!active) return
      if (preparing.current) {
        timer = window.setTimeout(poll, 2_000)
        return
      }
      try {
        if (approval.signer) {
          const state = await reconcileLedgerSwapApproval({
            signerEnded: () => signerEnd !== undefined,
            signal: signerWait.signal,
            readGraph,
            rejectTransfer: () => evmWalletClient.rejectTransfer(transactionId),
            hasUnsignedRequest: async () =>
              (await evmWalletClient.getExternalSigningRequest(transactionId)) !== null
          })
          if (!active) return
          if (state.kind === 'submitted') {
            onError(null)
            onApprovalSubmitted({ ...approval, graph: state.graph, signer: undefined })
          } else if (state.kind === 'waiting') {
            timer = window.setTimeout(poll, 2_000)
          } else {
            if (state.kind === 'failed') {
              await swapApprovalContinuationClient.clear(transactionId).catch(() => {})
              if (!active) return
            }
            onError(
              signerEnd === 'expired'
                ? 'The signing request expired. Review the Swap again.'
                : signerEnd
                  ? 'The signing tab is unavailable. Review the Swap again.'
                  : 'Token approval failed. Start a new Swap.'
            )
          }
          return
        }
        const status = await readSubmittedSwapApprovalStatus({
          walletId,
          accountId,
          transactionId: approval.graph.root.id
        })
        if (!active) return
        if (status.status === 'failed') {
          console.error(status.failure ?? 'Token approval failed')
          onError('Approve the token again to continue.')
          return
        }
        if (status.status === 'pending') {
          timer = window.setTimeout(poll, 2_000)
          return
        }
        const hasAllowance = await hasSubmittedSwapApprovalAllowance(chainId, approval)
        if (!active) return
        if (!hasAllowance) {
          timer = window.setTimeout(poll, 2_000)
          return
        }
        const result = await continueRef.current(true)
        if (active && result === 'pending') timer = window.setTimeout(poll, 2_000)
      } catch (error) {
        if (active) {
          console.error(error)
          timer = window.setTimeout(poll, 2_000)
        }
      }
    }
    void poll()
    return () => {
      active = false
      signerWait.abort()
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [phase, approval, walletId, accountId, chainId, requestKey, onError, onApprovalSubmitted])

  useEffect(() => {
    if (phase !== 'review' || !completedApprovalId.current) return
    const transactionId = completedApprovalId.current
    completedApprovalId.current = null
    void swapApprovalContinuationClient.clear(transactionId).catch(() => {})
  }, [phase])

  return () => continueAfterApproval()
}
