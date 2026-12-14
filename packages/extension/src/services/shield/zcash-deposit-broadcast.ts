import { ZEC_DECIMALS, WALLET_CONFIG } from '@/config/wallet'
import {
  assertShieldZcashDepositDeadline,
  bindShieldZcashDepositFee,
  shieldZcashDepositPaymentBinding,
  type ExternalShieldDeposit,
  type ReviewedShieldZcashDeposit
} from '@/core/transactions/confidential-funding/confidential-external-deposit'
import { isZcashHardwareKeySource } from '@/core/wallet/hardware-wallet-data'
import { prepareTransparentSpend } from '@/core/wallet/transparent-spend-preflight'
import {
  isTransactionSubmissionUnknown,
  requireSuccessfulTransfer,
  ZcashFeeQuoteExpiredError
} from '@/core/zcash/transfer-result'
import { marginalFeeForTier } from '@/core/zcash/fee-policy'
import { formatBaseUnitDecimalAmount } from '@/lib/number-format'
import { loadTransactions } from '@/lib/indexed-db'
import { logger } from '@/lib/logger'
import { buildAccountKey } from '@/store/account-data-store'
import { rehydrateWalletStore, useWalletStore } from '@/store/wallet-store'
import { computeExpiryHeight } from '@/core/zcash/expiry-height'
import type { WalletRuntimePorts } from '@/ports/runtime/wallet-runtime'
import { TimeoutError, withTimeout } from '@/lib/async-utils'

async function requireTransparentPayer(input: {
  readonly network: ExternalShieldDeposit['network']
  readonly keyDomainId: string
  readonly accountId: string
  readonly refundAddress: string
  readonly wallet: WalletRuntimePorts
}): Promise<number> {
  await rehydrateWalletStore()
  const walletState = useWalletStore.getState()
  if (
    walletState.currentNetwork !== input.network ||
    input.wallet.zcash.getNetwork() !== input.network ||
    walletState.currentWalletId !== input.keyDomainId ||
    walletState.currentAccountId !== input.accountId
  ) {
    throw new Error('Active Wallet Account changed')
  }
  const wallet = walletState.getWallet(input.keyDomainId)
  const account = walletState.getAccount(input.keyDomainId, input.accountId)
  if (!wallet || !account) throw new Error('Wallet account no longer available')
  if (isZcashHardwareKeySource(wallet.keySource)) {
    throw new Error('Transparent ZEC funding is not available for this hardware wallet.')
  }
  const fromAddress = account.addresses.transparent
  if (!fromAddress || fromAddress !== input.refundAddress) {
    throw new Error('Shield quote refund address is invalid.')
  }
  return account.derivationIndex
}

export async function quoteShieldZcashDeposit(
  input: ExternalShieldDeposit,
  wallet: WalletRuntimePorts
): Promise<ReviewedShieldZcashDeposit> {
  const amount = formatBaseUnitDecimalAmount(input.amountRaw, ZEC_DECIMALS)
  const accountIndex = await requireTransparentPayer({
    network: input.network,
    keyDomainId: input.keyDomainId,
    accountId: input.accountId,
    refundAddress: input.refundAddress,
    wallet
  })
  let txPaused = false
  try {
    wallet.sync.pauseForTx()
    txPaused = true
    const syncIdle = await wallet.sync.waitForWalletSyncIdle(
      input.keyDomainId,
      WALLET_CONFIG.SYNC.MAX_BLOCKING_WAIT_MS
    )
    if (!syncIdle) throw new Error('Wallet is syncing. Please try again after sync completes.')
    assertShieldZcashDepositDeadline(input.expiresAt)
    const walletCore = await wallet.zcash.getWalletCore(input.keyDomainId, input.accountId)
    await prepareTransparentSpend(walletCore, amount, accountIndex)
    const quotePaymentFee = async () => {
      assertShieldZcashDepositDeadline(input.expiresAt)
      const feeQuote = await walletCore.getFeeQuote()
      const marginalFeeZats = marginalFeeForTier('standard', feeQuote.standardMarginalFeeZats)
      const estimate = await walletCore.estimateTransferFee(
        input.depositAddress,
        amount,
        undefined,
        marginalFeeZats,
        'transparent',
        undefined,
        feeQuote.id
      )
      const fee = bindShieldZcashDepositFee({
        expiresAt: input.expiresAt,
        feeQuote,
        estimate,
        marginalFeeZats
      })
      if (
        (await requireTransparentPayer({
          network: input.network,
          keyDomainId: input.keyDomainId,
          accountId: input.accountId,
          refundAddress: input.refundAddress,
          wallet
        })) !== accountIndex
      ) {
        throw new Error('Active Wallet Account changed')
      }
      assertShieldZcashDepositDeadline(fee.submissionDeadline)
      return fee
    }
    const fee = await quotePaymentFee().catch(error => {
      if (!(error instanceof ZcashFeeQuoteExpiredError)) throw error
      return quotePaymentFee()
    })
    return Object.freeze({
      ...shieldZcashDepositPaymentBinding(input),
      accountIndex,
      ...fee
    })
  } finally {
    if (txPaused) wallet.sync.resumeAfterTx()
  }
}

export async function broadcastShieldZcashDeposit(input: {
  readonly walletId: string
  readonly accountId: string
  readonly depositAddress: string
  readonly amountRaw: string
  readonly refundAddress: string
  readonly verifyAuthorization: () => Promise<void>
  readonly wallet: WalletRuntimePorts
}): Promise<{ txHash: string }> {
  const accountIndex = await requireTransparentPayer({
    network: input.wallet.zcash.getNetwork(),
    keyDomainId: input.walletId,
    accountId: input.accountId,
    refundAddress: input.refundAddress,
    wallet: input.wallet
  })
  const walletState = useWalletStore.getState()
  const amount = formatBaseUnitDecimalAmount(input.amountRaw, ZEC_DECIMALS)
  const accountKey = buildAccountKey(walletState.currentNetwork, input.walletId, input.accountId)
  const recorded = await loadTransactions(accountKey)
  const previousPayments = recorded.filter(
    tx =>
      tx.type === 'send' &&
      tx.fromType === 'transparent' &&
      tx.to === input.depositAddress &&
      tx.depositAddress === input.depositAddress &&
      tx.from === input.refundAddress &&
      tx.amount === amount
  )
  const alreadyBroadcast = previousPayments.find(
    tx => /^[0-9a-fA-F]{64}$/.test(tx.txHash) && tx.status !== 'failed'
  )
  if (alreadyBroadcast?.txHash) return { txHash: alreadyBroadcast.txHash }
  if (previousPayments.some(tx => tx.status !== 'failed' || tx.txHash)) {
    throw new Error('ZEC deposit payment is already being submitted')
  }

  let txPaused = false
  let transactionId: string | undefined
  let broadcastHash: string | undefined
  let unknownSubmission: Error | undefined
  try {
    input.wallet.sync.pauseForTx()
    txPaused = true
    const syncIdle = await input.wallet.sync.waitForWalletSyncIdle(
      input.walletId,
      WALLET_CONFIG.SYNC.MAX_BLOCKING_WAIT_MS
    )
    if (!syncIdle) throw new Error('Wallet is syncing. Please try again after sync completes.')
    const walletCore = await input.wallet.zcash.getWalletCore(input.walletId, input.accountId)
    await prepareTransparentSpend(walletCore, amount, accountIndex)
    const feeQuote = await walletCore.getFeeQuote()
    const marginalFeeZats = marginalFeeForTier('standard', feeQuote.standardMarginalFeeZats)
    const feeEstimate = await walletCore.estimateTransferFee(
      input.depositAddress,
      amount,
      undefined,
      marginalFeeZats,
      'transparent',
      undefined,
      feeQuote.id
    )
    const fee = formatBaseUnitDecimalAmount(feeEstimate.feeZats, ZEC_DECIMALS)
    const fromAddress = useWalletStore.getState().getAccount(input.walletId, input.accountId)
      ?.addresses.transparent
    if (!fromAddress) throw new Error('Shield quote refund address is invalid.')
    const tx = await input.wallet.transactions.addTransaction({
      accountKey,
      transaction: {
        txHash: '',
        status: 'pending',
        type: 'send',
        amount,
        to: input.depositAddress,
        from: fromAddress,
        fromType: 'transparent',
        memo: '',
        fee,
        timestamp: Date.now(),
        network: walletState.currentNetwork,
        notified: false,
        depositAddress: input.depositAddress
      }
    })
    transactionId = tx.id
    let transferResult: Awaited<ReturnType<typeof walletCore.sendTransaction>> | null
    try {
      await input.verifyAuthorization()
      transferResult = await walletCore.sendTransaction(
        {
          to: input.depositAddress,
          amount,
          fundingSource: 'transparent',
          marginalFeeZats,
          feeQuoteId: feeQuote.id
        },
        feeEstimate.feeZats,
        undefined,
        accountIndex
      )
    } catch (error) {
      if (!isTransactionSubmissionUnknown(error)) throw error
      broadcastHash = error.txId
      unknownSubmission = error
      transferResult = null
    }
    if (!broadcastHash) {
      const successful = requireSuccessfulTransfer(transferResult!)
      broadcastHash = successful.txHash
    }
    const expiryHeight = await computeExpiryHeight(() =>
      withTimeout(walletCore.getLatestBlock(), 3_000, 'Transaction expiry height')
    ).catch(() => undefined)
    await input.wallet.transactions
      .updateTransaction(accountKey, tx.id, {
        txHash: broadcastHash,
        ...(expiryHeight !== undefined ? { expiryHeight } : {})
      })
      .catch(() => undefined)
    await input.wallet.zcashMonitor
      .addTransaction({
        txHash: broadcastHash,
        accountKey,
        walletId: input.walletId,
        accountId: input.accountId,
        transactionId: tx.id,
        amount,
        type: 'send',
        ...(expiryHeight !== undefined ? { expiryHeight } : {})
      })
      .catch(() => undefined)
    void input.wallet.catchUpAfterOnChainTx(input.walletId, input.accountId).catch(error => {
      logger.warn('Shield ZEC deposit catch-up failed', input.walletId, input.accountId)
      console.error('[ShieldZcashDeposit] catchUpAfterOnChainTx failed:', error)
      input.wallet.zcash.requestSync()
    })
    if (unknownSubmission) throw unknownSubmission
    return { txHash: broadcastHash }
  } catch (error) {
    if (isTransactionSubmissionUnknown(error)) throw error
    if (broadcastHash) return { txHash: broadcastHash }
    if (transactionId && !(error instanceof TimeoutError)) {
      await input.wallet.transactions
        .updateTransaction(accountKey, transactionId, { status: 'failed', notified: true })
        .catch(() => undefined)
    }
    throw error instanceof Error ? error : new Error('ZEC deposit payment failed')
  } finally {
    if (txPaused) input.wallet.sync.resumeAfterTx()
  }
}
