import { request as sendRuntimeRequest } from '@/lib/runtime-request'
import { readRuntimeResult } from '@/background/runtime/response'
import type {
  CombinedEvmSwapInput,
  CombinedEvmSwapProgress,
  SwapApprovalContinuation,
  SwapApprovalContinuationInput,
  SwapApprovalContinuationResult
} from '@/services/swap/types/continuation'
import { parseAccountId } from '@/core/accounts/domain'
import { parseKeyDomainId } from '@/core/keyring/domain'
import type { RheaSwapQuoteView } from '@/services/swap/providers/rhea'
import { parseTransactionId, type TransactionGraph } from '@/core/transactions/domain'
import { IndexedDbTransactionRepository } from '@/infrastructure/persistence/repositories'
import { evmWalletClient } from '@/popup/services/evm-wallet-client'
import type { QuoteDepositExecutionMode } from '@/popup/pages/swap/model/quote-deposit-transfer-client'
import { isCurrentRheaSwapQuote } from '@/popup/pages/swap/model/quote-review'

export interface SubmittedSwapApproval {
  readonly graph: TransactionGraph
  readonly awaitingHardwareSignature?: boolean
  readonly token: string
  readonly spender: string
  readonly amountRaw: string
  readonly owner: string
  readonly executionMode: QuoteDepositExecutionMode
}

export interface SwapApprovalIntent {
  readonly sourceAssetId?: string
  readonly destinationAssetId?: string
  readonly amountIn: string
  readonly recipientAddress: string | null | undefined
  readonly sourceMode: QuoteDepositExecutionMode
  readonly destinationMode: QuoteDepositExecutionMode
}

export interface SwapApprovalReview {
  readonly restoredQuote: RheaSwapQuoteView | null
  readonly reuseApprovedQuote: boolean
}

type LedgerSwapApprovalState =
  | { readonly kind: 'submitted'; readonly graph: TransactionGraph }
  | { readonly kind: 'waiting' | 'failed' | 'signer-ended' }

function observeLedgerSwapApproval(graph: TransactionGraph | null): LedgerSwapApprovalState {
  switch (graph?.root.status) {
    case 'signed':
    case 'broadcast':
    case 'confirming':
    case 'final':
      return { kind: 'submitted', graph }
    case 'failed':
      return { kind: 'failed' }
    default:
      return { kind: 'waiting' }
  }
}

export async function reconcileLedgerSwapApproval({
  signerEnded,
  signal,
  readGraph,
  rejectTransfer,
  hasUnsignedRequest
}: {
  readonly signerEnded: () => boolean
  readonly signal: AbortSignal
  readonly readGraph: () => Promise<TransactionGraph | null>
  readonly rejectTransfer: () => Promise<TransactionGraph>
  readonly hasUnsignedRequest: () => Promise<boolean>
}): Promise<LedgerSwapApprovalState> {
  signal.throwIfAborted()
  const observed = observeLedgerSwapApproval(await readGraph())
  signal.throwIfAborted()
  if (!signerEnded() || observed.kind !== 'waiting') return observed

  try {
    return observeLedgerSwapApproval(await rejectTransfer())
  } catch {
    signal.throwIfAborted()
    const latest = observeLedgerSwapApproval(await readGraph())
    signal.throwIfAborted()
    if (latest.kind !== 'waiting') return latest
    if (await hasUnsignedRequest()) return latest

    signal.throwIfAborted()
    const settled = observeLedgerSwapApproval(await readGraph())
    return settled.kind === 'waiting' ? { kind: 'signer-ended' } : settled
  }
}

async function request<T>(
  type: string,
  action: string,
  fields: Record<string, unknown>
): Promise<T> {
  return readRuntimeResult(
    await sendRuntimeRequest({ type, action, ...fields }),
    'Swap continuation is unavailable'
  ) as T
}

export const swapApprovalContinuationClient = {
  startCombined: (input: CombinedEvmSwapInput) =>
    request<CombinedEvmSwapProgress>('swap/combined-evm', 'start', { input }),
  getCombined: (transactionId: string) =>
    request<CombinedEvmSwapProgress | null>('swap/combined-evm', 'get', { transactionId }),
  save: (input: SwapApprovalContinuationInput) =>
    request<SwapApprovalContinuation>('swap/continuation', 'save', { input }),
  get: (transactionId: string) =>
    request<SwapApprovalContinuation | null>('swap/continuation', 'get', { transactionId }),
  continue: (transactionId: string) =>
    request<SwapApprovalContinuationResult>('swap/continuation', 'continue', { transactionId }),
  clear: (transactionId: string) => request<void>('swap/continuation', 'clear', { transactionId })
}

export function getSubmittedSwapApprovalChainId(approval: SubmittedSwapApproval | null) {
  const origin = approval?.graph.segments.find(segment => segment.role === 'origin')
  return origin?.target.kind === 'onchain' ? origin.target.chainId : null
}

export async function readSubmittedSwapApprovalStatus(input: {
  walletId: string
  accountId: string
  transactionId: string
}): Promise<
  | { status: 'failed'; failure: TransactionGraph['root']['failure'] }
  | { status: 'pending' | 'final' }
> {
  const graph = await new IndexedDbTransactionRepository().get(
    { keyDomainId: parseKeyDomainId(input.walletId), accountId: parseAccountId(input.accountId) },
    parseTransactionId(input.transactionId)
  )
  if (graph?.root.status === 'failed') return { status: 'failed', failure: graph.root.failure }
  return { status: graph?.root.status === 'final' ? 'final' : 'pending' }
}

function coversApprovedAmount(amountRaw: string, approval: SubmittedSwapApproval): boolean {
  return BigInt(amountRaw) >= BigInt(approval.amountRaw)
}

export async function hasSubmittedSwapApprovalAllowance(
  chainId: string,
  approval: SubmittedSwapApproval
): Promise<boolean> {
  const allowance = await evmWalletClient.getTokenAllowance(
    chainId,
    approval.token,
    approval.spender,
    approval.owner,
    approval.executionMode
  )
  return coversApprovedAmount(allowance, approval)
}

export async function continueSubmittedSwapApproval({
  approval,
  chainId,
  continuation,
  intent,
  requestKey,
  quote,
  quoteKey
}: {
  readonly approval: SubmittedSwapApproval
  readonly chainId: string
  readonly continuation: SwapApprovalContinuation | undefined
  readonly intent: SwapApprovalIntent
  readonly requestKey: string
  readonly quote: RheaSwapQuoteView | null
  readonly quoteKey: string | null
}): Promise<SwapApprovalReview | 'pending'> {
  let restoredQuote: RheaSwapQuoteView | null = null
  if (continuation) {
    if (
      continuation.transactionId !== approval.graph.root.id ||
      continuation.sourceAssetId !== intent.sourceAssetId ||
      continuation.destinationAssetId !== intent.destinationAssetId ||
      continuation.amountIn !== intent.amountIn ||
      continuation.recipientAddress !== intent.recipientAddress ||
      continuation.sourceMode !== intent.sourceMode ||
      continuation.destinationMode !== intent.destinationMode
    ) {
      throw new Error('Swap details changed. Start a new Swap.')
    }
    const resumed = await swapApprovalContinuationClient.continue(continuation.transactionId)
    if (
      resumed.status === 'pending' ||
      !coversApprovedAmount(resumed.approval.amountRaw, approval)
    ) {
      return 'pending'
    }
    if (
      resumed.quote &&
      continuation.quoteHandle === resumed.quote.quoteHandle &&
      resumed.quote.recipient.toLowerCase() === intent.recipientAddress?.toLowerCase() &&
      isCurrentRheaSwapQuote(resumed.quote, continuation.quoteRequestKey, requestKey)
    ) {
      restoredQuote = resumed.quote
    }
  } else if (!(await hasSubmittedSwapApprovalAllowance(chainId, approval))) {
    return 'pending'
  }

  return {
    restoredQuote,
    reuseApprovedQuote:
      restoredQuote !== null || isCurrentRheaSwapQuote(quote, quoteKey, requestKey)
  }
}
