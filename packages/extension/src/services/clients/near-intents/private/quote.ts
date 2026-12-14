import type { ConfidentialQuote } from '@/core/transactions/confidential-funding'
import {
  NOIR_APP_FEE_RECIPIENT,
  NOIR_PUBLIC_CONFIDENTIAL_TRANSFER_APP_FEES,
  NOIR_RECEIVE_REFERRAL,
  NOIR_SEND_REFERRAL,
  NOIR_SWAP_APP_FEES,
  NOIR_SWAP_REFERRAL
} from '../constants'
import type { IntentsAppFee } from '../types/fee'
import { isNoirPublicConfidentialTransferReferral } from '../validate'
import {
  assertConfidentialQuoteBinding,
  assertFlexibleExternalDepositQuoteBinding
} from '@/core/transactions/confidential-funding'
import { isNonZeroEvmAddress } from '../address'
import {
  isNearChainConfidentialProtocolAsset,
  NEAR_CONFIDENTIAL_DEPOSIT_MODE,
  normalizeNearConfidentialQuote
} from '../confidential-quote'
import type { NearIntentsViewer } from '../types'
import type { NearIntentsQuoteRequest } from '../types/near-intents'
import { createOneClickOrder } from '../order'
import {
  createNearIntentsQuoteRequest,
  matchesNearIntentsQuoteViewer,
  readOneClickAppFees,
  requestNearIntentsQuote
} from '../quote'
import { isAddress } from 'viem'
import { MAX_CONFIDENTIAL_PROVIDER_FEE_BPS } from './constants'
import {
  ConfidentialFundingApiError,
  isRecord,
  optionalString,
  positiveRaw,
  requestJson,
  requireRheaToken
} from './api'
import { optionalDepositMemo } from './status'
import type {
  ConfidentialExactOutputQuote,
  ConfidentialFundingContext,
  ConfidentialQuoteInput
} from './types'

export function readConfidentialQuoteAppFees(
  quote: ConfidentialQuote | undefined
): ReturnType<typeof readOneClickAppFees> {
  return readOneClickAppFees(quote?.quoteRequest.appFees)
}

type QuoteFeePolicy = 'wallet-required' | 'wallet-optional' | 'cluster'

function assertProxyQuoteFees(quote: ConfidentialQuote, policy: QuoteFeePolicy): void {
  const fees = readConfidentialQuoteAppFees(quote)
  if (policy === 'cluster') {
    if (fees.length > 2) throw new Error('Cluster quote app fees are invalid')
    return
  }
  const providerFees = fees.filter(entry => entry.recipient !== NOIR_APP_FEE_RECIPIENT)
  if (policy === 'wallet-required' && providerFees.length === fees.length) {
    throw new Error('Confidential quote is missing the wallet fee recipient')
  }
  if (
    providerFees.length > 1 ||
    providerFees.some(entry => entry.fee > MAX_CONFIDENTIAL_PROVIDER_FEE_BPS)
  ) {
    throw new Error('Confidential provider fee quote is invalid')
  }
}

/**
 * Near Intents charges quoteRequest app fees in integer raw units (bps / 10_000).
 * A positive fee that truncates to 0 is later rejected with business code 2002.
 * amountOut staying equal to amountIn is the same outcome from the provider.
 */
export function confidentialQuoteAppFeeUnrepresentable(quote: ConfidentialQuote): boolean {
  const feeBps = readConfidentialQuoteAppFees(quote).reduce((sum, fee) => sum + fee.fee, 0)
  if (feeBps <= 0) return false
  if (feeBps > 10_000) throw new Error('Confidential quote app fees are invalid')
  const amountIn = quote.quote.amountIn
  const amountOut = quote.quote.amountOut
  if (!/^(0|[1-9]\d*)$/.test(amountIn) || !/^(0|[1-9]\d*)$/.test(amountOut)) {
    throw new Error('Confidential quote amount is invalid')
  }
  if ((BigInt(amountIn) * BigInt(feeBps)) / 10_000n === 0n) return true
  return BigInt(amountOut) === BigInt(amountIn)
}

export function parseQuote(
  value: unknown,
  viewer: NearIntentsViewer | null = null,
  feePolicy: QuoteFeePolicy
): ConfidentialQuote {
  if (!isRecord(value) || !isRecord(value.quote) || !isRecord(value.quoteRequest)) {
    throw new Error('Confidential quote response is invalid')
  }
  const quote = value.quote
  const deadline =
    optionalString(quote, 'deadline') ??
    optionalString(quote, 'timeWhenInactive') ??
    optionalString(value.quoteRequest, 'deadline')
  if (!deadline || !Number.isFinite(Date.parse(deadline))) {
    throw new Error('Confidential quote deadline is invalid')
  }
  const depositMemo = optionalDepositMemo(quote)
  const depositAddress = typeof quote.depositAddress === 'string' ? quote.depositAddress : ''
  if (!matchesNearIntentsQuoteViewer(value.quoteRequest, viewer)) {
    throw new Error('Confidential quote has an unexpected status viewer')
  }
  const withdrawFee = optionalRawAmount(quote.withdrawFee)
  const refundFee = optionalRawAmount(quote.refundFee)
  const parsed = Object.freeze({
    correlationId: requiredCorrelation(value),
    ...(viewer && depositAddress
      ? { oneClickOrder: createOneClickOrder(depositAddress, depositMemo, viewer) }
      : {}),
    quoteRequest: Object.freeze({ ...value.quoteRequest }),
    quote: Object.freeze({
      amountIn: positiveRaw(quote.amountIn, 'Confidential input amount'),
      ...(quote.minAmountIn !== undefined
        ? { minAmountIn: positiveRaw(quote.minAmountIn, 'Confidential minimum input') }
        : {}),
      amountOut: positiveRaw(quote.amountOut, 'Confidential output amount'),
      minAmountOut: positiveRaw(
        quote.minAmountOut ?? quote.amountOut,
        'Confidential minimum output'
      ),
      depositAddress,
      ...(depositMemo ? { depositMemo } : {}),
      deadline,
      ...(withdrawFee ? { withdrawFee } : {}),
      ...(refundFee ? { refundFee } : {}),
      ...(typeof quote.timeEstimate === 'number' &&
      Number.isFinite(quote.timeEstimate) &&
      quote.timeEstimate >= 0
        ? { timeEstimate: quote.timeEstimate }
        : {})
    })
  })
  assertProxyQuoteFees(parsed, feePolicy)
  return parsed
}

function optionalRawAmount(value: unknown): string | undefined {
  return typeof value === 'string' && /^\d+$/.test(value) ? value : undefined
}

const BRIDGE_MINIMUM_AMOUNT = /amount is too low for bridge,?\s*try at least (0|[1-9][0-9]*)\b/i

function reportedBridgeMinimum(error: unknown): string | undefined {
  return error instanceof ConfidentialFundingApiError && error.status === 400
    ? error.message.match(BRIDGE_MINIMUM_AMOUNT)?.[1]
    : undefined
}

/** Quote probe when the bridge reports a zero floor. One tenth of a token, not a deposit minimum. */
function zeroFloorProbeRaw(decimals: number): string | undefined {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) return undefined
  if (decimals === 0) return '1'
  return (10n ** BigInt(decimals - 1)).toString()
}

function bufferedFlexibleDepositAmount(minimumRaw: string): string {
  if (minimumRaw.length > 78) throw new Error('Confidential minimum input is invalid')
  const minimum = BigInt(minimumRaw)
  const amountRaw = (minimum + (minimum + 9n) / 10n).toString()
  if (amountRaw.length > 78) throw new Error('Confidential input amount is invalid')
  return amountRaw
}

/** 1Click prices a wallet fee only when the quote request names it. */
function confidentialQuoteAppFees(purpose: 'send' | 'swap'): readonly IntentsAppFee[] {
  return purpose === 'swap' ? NOIR_SWAP_APP_FEES : NOIR_PUBLIC_CONFIDENTIAL_TRANSFER_APP_FEES
}

function quotedAppFeesCover(actual: unknown, expected: unknown): boolean {
  if (!Array.isArray(expected)) return false
  const requested = readOneClickAppFees(expected)
  const echoed = readOneClickAppFees(actual === undefined ? [] : actual)
  return requested.every(fee =>
    echoed.some(entry => entry.recipient === fee.recipient && entry.fee === fee.fee)
  )
}

function matchesQuotedRequest(
  echoed: ConfidentialQuote['quoteRequest'],
  request: NearIntentsQuoteRequest
): boolean {
  return Object.entries(request).every(([key, expected]) => {
    const actual = echoed[key as keyof typeof echoed]
    if (key === 'quoteWaitingTimeMs') return true
    if (key === 'appFees') return quotedAppFeesCover(actual, expected)
    if (actual === expected) return true
    if (typeof actual !== 'string' || typeof expected !== 'string') return false
    if (key === 'deadline') return Date.parse(actual) === Date.parse(expected)
    return (
      (key === 'recipient' || key === 'refundTo') &&
      isAddress(expected) &&
      actual.toLowerCase() === expected.toLowerCase()
    )
  })
}

function assertNearConfidentialQuoteMemo(nearSource: boolean, quote: ConfidentialQuote): void {
  if (nearSource && quote.quote.depositMemo) {
    throw new Error('NEAR Shield quote must not include a memo')
  }
}

function requiredCorrelation(value: Record<string, unknown>): string {
  const correlationId = value.correlationId
  if (typeof correlationId !== 'string' || !correlationId.trim()) {
    throw new Error('Confidential correlation ID is missing')
  }
  return correlationId.trim()
}

export async function quote(
  context: ConfidentialFundingContext,
  input: ConfidentialQuoteInput,
  signal?: AbortSignal
): Promise<ConfidentialQuote> {
  const isWithdrawal =
    input.depositType === 'CONFIDENTIAL_INTENTS' && input.recipientType === 'DESTINATION_CHAIN'
  const isClusterWithdrawal = input.settlement === 'cluster'
  const isDeposit =
    input.depositType === 'ORIGIN_CHAIN' && input.recipientType === 'CONFIDENTIAL_INTENTS'
  const isOnchainRoute =
    input.depositType === 'ORIGIN_CHAIN' &&
    input.refundType === 'ORIGIN_CHAIN' &&
    input.recipientType === 'DESTINATION_CHAIN'
  const isPublicTransfer =
    isOnchainRoute && isNoirPublicConfidentialTransferReferral(input.referral)
  const isOnchainTransfer = input.settlement === 'onchain-transfer'
  const isPrivateWithdrawal =
    input.settlement === 'private-withdrawal' &&
    input.referral === NOIR_SWAP_REFERRAL &&
    input.depositType === 'ORIGIN_CHAIN' &&
    input.refundType === 'CONFIDENTIAL_INTENTS' &&
    input.recipientType === 'DESTINATION_CHAIN' &&
    input.refundTo === undefined &&
    isNonZeroEvmAddress(input.signerId)
  const isInternalSwap =
    input.depositType === 'CONFIDENTIAL_INTENTS' &&
    input.refundType === 'CONFIDENTIAL_INTENTS' &&
    input.recipientType === 'CONFIDENTIAL_INTENTS' &&
    input.recipient.toLowerCase() === input.signerId.toLowerCase() &&
    input.refundTo === undefined &&
    input.originAsset !== input.destinationAsset
  const isConfidentialAccountTransfer =
    input.depositType === 'CONFIDENTIAL_INTENTS' &&
    input.refundType === 'CONFIDENTIAL_INTENTS' &&
    input.recipientType === 'CONFIDENTIAL_INTENTS' &&
    input.recipient.toLowerCase() !== input.signerId.toLowerCase() &&
    input.refundTo === undefined
  if (
    (isClusterWithdrawal && !isWithdrawal) ||
    (isOnchainTransfer && (!isOnchainRoute || input.referral !== NOIR_SWAP_REFERRAL)) ||
    (input.settlement === 'private-withdrawal' && !isPrivateWithdrawal) ||
    (!isWithdrawal &&
      !isDeposit &&
      !isInternalSwap &&
      !isConfidentialAccountTransfer &&
      !isPublicTransfer &&
      !isOnchainTransfer &&
      !isPrivateWithdrawal)
  ) {
    throw new Error('Confidential quote route is invalid')
  }
  const normalized = normalizeNearConfidentialQuote(input)
  const nearSource = isNearChainConfidentialProtocolAsset(normalized.originAsset)
  const feePurpose =
    input.feePurpose === 'send' || input.feePurpose === 'swap'
      ? input.feePurpose
      : isInternalSwap || (input.referral === NOIR_SWAP_REFERRAL && !input.settlement)
        ? 'swap'
        : 'send'
  const appFees =
    isClusterWithdrawal || isOnchainTransfer || isPrivateWithdrawal
      ? undefined
      : confidentialQuoteAppFees(isInternalSwap ? 'swap' : 'send')
  const request = createNearIntentsQuoteRequest({
    dry: normalized.dry,
    swapType: 'EXACT_INPUT',
    slippageTolerance: normalized.slippageBps,
    originAsset: normalized.originAsset,
    depositType: normalized.depositType,
    destinationAsset: normalized.destinationAsset,
    amount: normalized.amountRaw,
    refundTo: normalized.refundTo ?? normalized.signerId,
    refundType: normalized.refundType,
    recipient: normalized.recipient,
    recipientType: normalized.recipientType,
    ...(nearSource ? { depositMode: NEAR_CONFIDENTIAL_DEPOSIT_MODE } : {}),
    referral: normalized.referral,
    ...(appFees ? { appFees } : {}),
    confidentiality: 'basic'
  })
  const explicitViewer = input.dry ? undefined : input.viewer
  const viewer =
    input.dry || explicitViewer === null
      ? null
      : (explicitViewer ??
        (input.refundType === 'CONFIDENTIAL_INTENTS' && !nearSource
          ? ({
              chainFamily: 'evm',
              walletAddress: input.signerId,
              signingMode: 'public'
            } as const)
          : null))
  const priced = parseQuote(
    await requestNearIntentsQuote(context.config.oneClickApiUrl, request, requestJson, {
      viewer,
      signal,
      accessToken: requireRheaToken(context, feePurpose)
    }),
    viewer,
    isClusterWithdrawal
      ? 'cluster'
      : isOnchainTransfer || isPrivateWithdrawal
        ? 'wallet-optional'
        : 'wallet-required'
  )
  if (!matchesQuotedRequest(priced.quoteRequest, request)) {
    throw new Error('Confidential quote does not match the requested funding route')
  }
  assertNearConfidentialQuoteMemo(nearSource, priced)
  assertConfidentialQuoteBinding(priced, normalized)
  return priced
}

export async function quoteFlexibleDeposit(
  context: ConfidentialFundingContext,
  input: {
    readonly originAsset: string
    readonly signerId: string
    readonly refundTo: string
    readonly slippageBps: number
    readonly viewer: NearIntentsViewer
    readonly decimals: number
  }
): Promise<ConfidentialQuote> {
  const normalized = normalizeNearConfidentialQuote({
    originAsset: input.originAsset,
    recipient: input.signerId,
    refundTo: input.refundTo,
    recipientType: 'CONFIDENTIAL_INTENTS',
    refundType: 'ORIGIN_CHAIN'
  })
  const nearSource = isNearChainConfidentialProtocolAsset(normalized.originAsset)
  const request = createNearIntentsQuoteRequest({
    dry: true,
    swapType: 'FLEX_INPUT',
    slippageTolerance: input.slippageBps,
    originAsset: normalized.originAsset,
    depositType: 'ORIGIN_CHAIN',
    destinationAsset: input.originAsset,
    amount: '1',
    refundTo: normalized.refundTo ?? input.refundTo,
    refundType: 'ORIGIN_CHAIN',
    recipient: normalized.recipient,
    recipientType: 'CONFIDENTIAL_INTENTS',
    ...(nearSource ? { depositMode: NEAR_CONFIDENTIAL_DEPOSIT_MODE } : {}),
    referral: NOIR_RECEIVE_REFERRAL,
    appFees: confidentialQuoteAppFees('send'),
    confidentiality: 'basic'
  })
  const binding = {
    originAsset: input.originAsset,
    destinationAsset: input.originAsset,
    amountRaw: request.amount,
    signerId: input.signerId,
    refundTo: input.refundTo,
    recipient: input.signerId,
    depositType: 'ORIGIN_CHAIN' as const,
    refundType: 'ORIGIN_CHAIN' as const,
    recipientType: 'CONFIDENTIAL_INTENTS' as const,
    slippageBps: input.slippageBps
  }
  let minimumInputRaw: string
  let usedZeroFloorProbe = false
  try {
    const quoted = parseQuote(
      await requestNearIntentsQuote(context.config.oneClickApiUrl, request, requestJson, {
        viewer: null,
        accessToken: requireRheaToken(context, 'send')
      }),
      null,
      'wallet-optional'
    )
    assertFlexibleExternalDepositQuoteBinding(quoted, binding, Date.now(), true)
    assertNearConfidentialQuoteMemo(nearSource, quoted)
    minimumInputRaw = quoted.quote.minAmountIn!
  } catch (error) {
    const reported = reportedBridgeMinimum(error)
    const minimum = reported === '0' ? zeroFloorProbeRaw(input.decimals) : reported
    if (!minimum || minimum.length > 78 || BigInt(minimum) <= BigInt(request.amount)) throw error
    usedZeroFloorProbe = reported === '0'
    minimumInputRaw = minimum
  }
  const quoteAtFloor = async (floorRaw: string): Promise<ConfidentialQuote> => {
    const amountRaw = bufferedFlexibleDepositAmount(floorRaw)
    const pricedRequest = { ...request, dry: false, amount: amountRaw }
    const pricedBinding = { ...binding, amountRaw }
    const priced = parseQuote(
      await requestNearIntentsQuote(context.config.oneClickApiUrl, pricedRequest, requestJson, {
        viewer: input.viewer,
        accessToken: requireRheaToken(context, 'send')
      }),
      input.viewer,
      'wallet-required'
    )
    assertFlexibleExternalDepositQuoteBinding(priced, pricedBinding)
    assertNearConfidentialQuoteMemo(nearSource, priced)
    return priced
  }
  try {
    return await quoteAtFloor(minimumInputRaw)
  } catch (error) {
    if (!usedZeroFloorProbe) throw error
    const reported = reportedBridgeMinimum(error)
    if (
      !reported ||
      reported === '0' ||
      reported.length > 78 ||
      BigInt(reported) <= BigInt(minimumInputRaw)
    ) {
      throw error
    }
    return quoteAtFloor(reported)
  }
}

export async function quoteExactOutput(
  context: ConfidentialFundingContext,
  input: {
    readonly asset: string
    readonly amountOutRaw: string
    readonly sender: string
    readonly recipient: string
    readonly slippageBps: number
    readonly viewer: NearIntentsViewer
  }
): Promise<ConfidentialExactOutputQuote> {
  const request = createNearIntentsQuoteRequest({
    dry: false,
    swapType: 'EXACT_OUTPUT',
    slippageTolerance: input.slippageBps,
    originAsset: input.asset,
    depositType: 'ORIGIN_CHAIN',
    destinationAsset: input.asset,
    amount: positiveRaw(input.amountOutRaw, 'Confidential target amount'),
    refundTo: input.sender,
    refundType: 'ORIGIN_CHAIN',
    recipient: input.recipient,
    recipientType: 'DESTINATION_CHAIN',
    referral: NOIR_SEND_REFERRAL,
    confidentiality: 'basic'
  })
  const value = await requestNearIntentsQuote(context.config.oneClickApiUrl, request, requestJson, {
    viewer: input.viewer,
    accessToken: requireRheaToken(context, 'send')
  })
  const quoted = parseQuote(value, input.viewer, 'wallet-optional')
  const rawQuote = isRecord(value) && isRecord(value.quote) ? value.quote : null
  const minimumInputRaw = positiveRaw(rawQuote?.minAmountIn, 'Confidential minimum input')
  const expirationValues = [
    rawQuote?.deadline,
    rawQuote?.timeWhenInactive,
    quoted.quoteRequest.deadline
  ].filter(value => value !== undefined && value !== null)
  const expirations = expirationValues.map(value =>
    typeof value === 'string' ? Date.parse(value) : Number.NaN
  )
  const expiresAt = Math.min(...expirations)
  if (
    Object.entries(request).some(([key, expected]) => {
      const actual = quoted.quoteRequest[key]
      if (key === 'quoteWaitingTimeMs') return false
      if (key === 'appFees') return !quotedAppFeesCover(actual, expected)
      if (key === 'deadline') {
        return typeof actual !== 'string' || Date.parse(actual) !== Date.parse(String(expected))
      }
      return key === 'recipient' || key === 'refundTo'
        ? typeof actual !== 'string' ||
            !isAddress(actual) ||
            actual.toLowerCase() !== String(expected).toLowerCase()
        : actual !== expected
    }) ||
    quoted.quote.amountOut !== input.amountOutRaw ||
    quoted.quote.minAmountOut !== input.amountOutRaw ||
    BigInt(minimumInputRaw) > BigInt(quoted.quote.amountIn) ||
    !isNonZeroEvmAddress(quoted.quote.depositAddress) ||
    expirations.length === 0 ||
    expirations.some(value => !Number.isSafeInteger(value)) ||
    expiresAt <= Date.now()
  ) {
    throw new Error('Confidential exact-output quote does not match the requested transfer')
  }
  return Object.freeze({ ...quoted, minimumInputRaw, expiresAt })
}
