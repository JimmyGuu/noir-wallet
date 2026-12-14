import { formatSwapReceiveSymbol } from '@/lib/swap-receive-symbol'
import { homeActivityPath } from '@/popup/services/home-navigation'
import { SwapApprovalSubmittedView } from '@/popup/components/transaction/SwapApprovalSubmittedView'
import { SwapStatusDisplay } from '@/popup/components/swap/SwapStatus'
import { readSwapPageRefs, readSwapPageView } from '../swap-page-store'
import type { SwapPageSources } from '../types'

type SwapRenderNavigation = {
  readonly goBack: () => void
  readonly navigate: (path: string, options?: { replace?: boolean }) => void
}

export function renderSwapApprovalProgress({
  actions,
  goBack,
  navigate,
  session
}: SwapPageSources & SwapRenderNavigation) {
  const {
    crossChainSendRequested,
    currentNetwork,
    isPreparingReview,
    liveQuoteRequest,
    quoteResult,
    swap,
    walletSourcesScope
  } = readSwapPageView()
  const {
    activityDomain,
    backgroundCombinedProgress,
    combinedApprovalNetwork,
    resetQuoteReview,
    setApprovalReviewScope,
    setBackgroundCombinedProgress,
    setCombinedApprovalNetwork,
    walletSourcesLoading
  } = session
  const { backgroundApprovalPending, handleReturnToInput, refreshExpiredReview } = actions
  if (backgroundCombinedProgress && combinedApprovalNetwork && swap.tokenIn && swap.tokenOut) {
    const managed = backgroundCombinedProgress
    return (
      <SwapStatusDisplay
        network={currentNetwork}
        status={null}
        actionName={crossChainSendRequested ? 'Send' : 'Swap'}
        tokenInSymbol={swap.tokenIn.symbol}
        tokenOutSymbol={formatSwapReceiveSymbol(swap.tokenOut)}
        amountIn={swap.amountIn}
        amountOut={swap.amountOut}
        originChain={swap.tokenIn.blockchain}
        destinationChain={swap.tokenOut.blockchain}
        router={quoteResult?.router}
        approvalProgress={{
          ...combinedApprovalNetwork,
          transactionHash: managed.approvalHash,
          status:
            managed.status === 'approving'
              ? 'confirming'
              : managed.status === 'approval-failed'
                ? 'failed'
                : 'confirmed'
        }}
        beforeSubmission={
          managed.status === 'review-required'
            ? {
                kind: 'review-required',
                error: managed.message,
                continueDisabled: isPreparingReview || !liveQuoteRequest || walletSourcesLoading,
                onContinue: () => {
                  setBackgroundCombinedProgress(null)
                  setCombinedApprovalNetwork(null)
                  setApprovalReviewScope(walletSourcesScope)
                  resetQuoteReview()
                  void refreshExpiredReview()
                }
              }
            : managed.status === 'approval-failed'
              ? {
                  kind: 'approval-failed',
                  error: managed.message,
                  onEdit: () => {
                    setBackgroundCombinedProgress(null)
                    setCombinedApprovalNetwork(null)
                    setApprovalReviewScope(walletSourcesScope)
                    resetQuoteReview()
                    void refreshExpiredReview()
                  }
                }
              : { kind: 'submitting' }
        }
        onClose={backgroundApprovalPending ? goBack : handleReturnToInput}
        onViewActivity={() =>
          navigate(
            homeActivityPath(
              activityDomain,
              managed.status === 'broadcast' ? managed.swapId : undefined
            )
          )
        }
      />
    )
  }
  return null
}

export function renderSwapApprovalPending({
  actions,
  navigate,
  session
}: SwapPageSources & Pick<SwapRenderNavigation, 'navigate'>) {
  const {
    crossChainSendRequested,
    currentNetwork,
    isPreparingReview,
    liveQuoteRequest,
    swap,
    viewStep
  } = readSwapPageView()
  const {
    activityDomain,
    approvalError,
    submittedApproval,
    walletOwnedSource,
    walletSourcesLoading
  } = session
  const { handleContinueAfterApproval } = actions
  const { combinedSwapConsent } = readSwapPageRefs()
  if (viewStep === 'approval-pending' && submittedApproval && swap.tokenIn) {
    return (
      <SwapApprovalSubmittedView
        approval={submittedApproval}
        token={swap.tokenIn}
        networkName={walletOwnedSource?.chain.chain.displayName}
        network={currentNetwork}
        isSend={crossChainSendRequested}
        error={approvalError}
        loading={isPreparingReview}
        disabled={isPreparingReview || !liveQuoteRequest || walletSourcesLoading}
        awaitingHardwareSignature={submittedApproval.signer !== undefined}
        onContinue={() => {
          combinedSwapConsent.current = null
          void handleContinueAfterApproval()
        }}
        onOpenActivity={() =>
          navigate(homeActivityPath(activityDomain, submittedApproval.graph.root.id))
        }
      />
    )
  }
  return null
}
