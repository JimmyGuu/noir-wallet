import { requireSuccessfulTransfer } from '@/core/zcash/transfer-result'
import { backgroundZcashWalletRuntime } from '../zcash-wallet-runtime'
import { fourMemeBuildDigest, type FourMemeMcaBuild, type FourMemeUnsignedTx } from './digest'
import { ensureFourMemeMca } from './mca'
import { signFourMemeReceivingPayload } from './keyring'
import { createFourMemeBscRpc, readFourMemeNativeBalance, type FourMemeBscRpc } from './bsc'
import { finalizeFourMemeOmniTrade } from './finalize'
import { FOUR_MEME_BSC_ZEC, FOUR_MEME_GAS_BOOTSTRAP_WEI } from './origin'
import { fundFourMemeReceivingAddress, isGasStationBalanceError } from './gas'
import type { FourMemeDirection } from './store'
import type { Network } from '@/types'

export type { FourMemeUnsignedTx }
export { fourMemeBuildDigest }

export interface FourMemeBuild {
  readonly quoteId: string
  readonly direction: FourMemeDirection
  readonly referenceId: string
  readonly amount: string
  readonly digest: string
  readonly mca?: FourMemeMcaBuild
  readonly approve?: FourMemeUnsignedTx
  readonly transaction?: FourMemeUnsignedTx
  readonly typedDataJson?: string
  readonly omniTradeMessage?: string
  readonly zcashTransfer?: {
    readonly to: string
    readonly amount: string
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function readTx(value: unknown): FourMemeUnsignedTx | undefined {
  const record = asRecord(value)
  if (!record) return undefined
  if (typeof record.to !== 'string' || typeof record.data !== 'string') return undefined
  return Object.freeze({
    to: record.to,
    data: record.data,
    value: typeof record.value === 'string' ? record.value : '0',
    ...(typeof record.from === 'string' ? { from: record.from } : {})
  })
}

export function parseFourMemeBuild(value: unknown): FourMemeBuild {
  const record = asRecord(value)
  if (!record) throw new Error('Shield build is invalid.')
  if (
    typeof record.quoteId !== 'string' ||
    (record.direction !== 'shield' && record.direction !== 'unshield') ||
    typeof record.referenceId !== 'string' ||
    typeof record.amount !== 'string' ||
    typeof record.digest !== 'string'
  ) {
    throw new Error('Shield build is invalid.')
  }
  const mca = asRecord(record.mca)
  const zcash = asRecord(record.zcashTransfer)
  return Object.freeze({
    quoteId: record.quoteId,
    direction: record.direction,
    referenceId: record.referenceId,
    amount: record.amount,
    digest: record.digest,
    ...(mca
      ? {
          mca: Object.freeze({
            required: mca.required === true,
            ...(typeof mca.messageToSign === 'string' ? { messageToSign: mca.messageToSign } : {}),
            ...(typeof mca.typedDataJson === 'string' ? { typedDataJson: mca.typedDataJson } : {}),
            ...(typeof mca.feeAmount === 'string' ? { feeAmount: mca.feeAmount } : {}),
            ...(typeof mca.feeTokenId === 'string' ? { feeTokenId: mca.feeTokenId } : {}),
            ...(typeof mca.identityKey === 'string' ? { identityKey: mca.identityKey } : {})
          })
        }
      : {}),
    ...(readTx(record.approve) ? { approve: readTx(record.approve) } : {}),
    ...(readTx(record.transaction) ? { transaction: readTx(record.transaction) } : {}),
    ...(typeof record.typedDataJson === 'string' ? { typedDataJson: record.typedDataJson } : {}),
    ...(typeof record.omniTradeMessage === 'string'
      ? { omniTradeMessage: record.omniTradeMessage }
      : {}),
    ...(zcash && typeof zcash.to === 'string' && typeof zcash.amount === 'string'
      ? { zcashTransfer: Object.freeze({ to: zcash.to, amount: zcash.amount }) }
      : {})
  })
}

function assertReceivingTx(tx: FourMemeUnsignedTx, receiving: string, label: string): void {
  if (tx.from && tx.from.toLowerCase() !== receiving.toLowerCase()) {
    throw new Error(`Shield ${label} sender does not match the locked receiving address.`)
  }
}

async function fillAndSignTransaction(input: {
  rpc: FourMemeBscRpc
  keyDomainId: string
  accountIndex: number
  addressIndex: number
  from: string
  tx: FourMemeUnsignedTx
}): Promise<string> {
  const nonce = await input.rpc.getTransactionCount(input.from, 'pending')
  const gasPrice = await input.rpc.getGasPrice()
  const gas = await input.rpc.estimateGas({
    from: input.from,
    to: input.tx.to,
    data: input.tx.data,
    valueRaw: input.tx.value.startsWith('0x')
      ? BigInt(input.tx.value).toString()
      : BigInt(input.tx.value || '0').toString()
  })
  const signed = await signFourMemeReceivingPayload({
    keyDomainId: input.keyDomainId,
    accountIndex: input.accountIndex,
    addressIndex: input.addressIndex,
    kind: 'transaction',
    transaction: {
      type: 'legacy',
      chainId: 56,
      nonce: Number(BigInt(nonce)),
      gas: BigInt(gas),
      gasPrice: BigInt(gasPrice),
      to: input.tx.to,
      data: input.tx.data,
      value: BigInt(input.tx.value || '0')
    }
  })
  if (!signed.signedTransaction) throw new Error('Four.meme transaction signing failed')
  return signed.signedTransaction
}

async function waitForReceipt(rpc: FourMemeBscRpc, hash: string): Promise<void> {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const receipt = await rpc.requestDAppRead('eth_getTransactionReceipt', [hash])
    if (receipt && typeof receipt === 'object') {
      const status = (receipt as { status?: unknown }).status
      if (status === '0x1' || status === '1' || status === 1) return
      throw new Error('The BNB Chain transaction failed.')
    }
    await new Promise(resolve => setTimeout(resolve, 2_000))
  }
  throw new Error('The BNB Chain transaction was not confirmed.')
}

export async function ensureFourMemeGas(input: {
  readonly rpc: FourMemeBscRpc
  readonly network: Network
  readonly keyDomainId: string
  readonly accountIndex: number
  readonly addressIndex: number
  readonly address: string
  readonly direction: FourMemeDirection
  readonly referenceId: string
  readonly onStatus: (status: 'awaiting-gas' | 'funding-gas') => Promise<void>
}): Promise<void> {
  const native = await readFourMemeNativeBalance(input.rpc, input.address)
  if (native >= FOUR_MEME_GAS_BOOTSTRAP_WEI) return
  await input.onStatus('funding-gas')
  try {
    await fundFourMemeReceivingAddress({
      network: input.network,
      keyDomainId: input.keyDomainId,
      accountIndex: input.accountIndex,
      addressIndex: input.addressIndex,
      address: input.address,
      amount: FOUR_MEME_GAS_BOOTSTRAP_WEI.toString(),
      direction: input.direction,
      referenceId: input.referenceId,
      onStatus: () => undefined
    })
  } catch (error) {
    if (isGasStationBalanceError(error)) {
      await input.onStatus('awaiting-gas')
      throw new Error('Gas Station balance is unavailable. Deposit to continue.')
    }
    throw error
  }
}

async function signAndBroadcastReceivingTx(input: {
  rpc: FourMemeBscRpc
  keyDomainId: string
  accountIndex: number
  addressIndex: number
  receivingAddress: string
  tx: FourMemeUnsignedTx
  label: string
}): Promise<string> {
  assertReceivingTx(input.tx, input.receivingAddress, input.label)
  const signed = await fillAndSignTransaction({
    rpc: input.rpc,
    keyDomainId: input.keyDomainId,
    accountIndex: input.accountIndex,
    addressIndex: input.addressIndex,
    from: input.receivingAddress,
    tx: input.tx
  })
  const hash = await input.rpc.broadcastRawTransaction(signed)
  await waitForReceipt(input.rpc, hash)
  return hash
}

async function sendShieldedUnshield(input: {
  keyDomainId: string
  accountId: string
  accountIndex: number
  to: string
  amount: string
}): Promise<string> {
  const core = await backgroundZcashWalletRuntime.getWalletCore(input.keyDomainId, input.accountId)
  const feeQuote = await core.getFeeQuote()
  const estimate = await core.estimateTransferFee(
    input.to,
    input.amount,
    undefined,
    feeQuote.standardMarginalFeeZats,
    'shielded',
    undefined,
    feeQuote.id
  )
  const result = await core.sendTransaction(
    {
      to: input.to,
      amount: input.amount,
      fundingSource: 'shielded',
      marginalFeeZats: feeQuote.standardMarginalFeeZats,
      feeQuoteId: feeQuote.id
    },
    estimate.feeZats,
    undefined,
    input.accountIndex,
    undefined,
    false
  )
  return requireSuccessfulTransfer(result).txHash
}

export async function executeFourMemeBuild(input: {
  readonly build: FourMemeBuild
  readonly network: Network
  readonly keyDomainId: string
  readonly accountId: string
  readonly accountIndex: number
  readonly addressIndex: number
  readonly receivingAddress: string
  readonly shieldedAddress: string
  readonly onStatus?: (
    status: 'awaiting-gas' | 'funding-gas' | 'setting-up-account' | 'bridging'
  ) => Promise<void>
}): Promise<{ transactionHash?: string }> {
  const rpc = createFourMemeBscRpc()
  await rpc.assertExpectedChain()
  const needsReceivingGas =
    input.build.direction === 'shield' || Boolean(input.build.transaction || input.build.approve)
  if (needsReceivingGas) {
    await ensureFourMemeGas({
      rpc,
      network: input.network,
      keyDomainId: input.keyDomainId,
      accountIndex: input.accountIndex,
      addressIndex: input.addressIndex,
      address: input.receivingAddress,
      direction: input.build.direction,
      referenceId: input.build.referenceId,
      onStatus: async status => {
        await input.onStatus?.(status)
      }
    })
  }

  if (input.build.mca?.required) {
    await input.onStatus?.('setting-up-account')
    await ensureFourMemeMca({
      rpc,
      keyDomainId: input.keyDomainId,
      accountId: input.accountId,
      accountIndex: input.accountIndex,
      addressIndex: input.addressIndex,
      receivingAddress: input.receivingAddress,
      shieldedAddress: input.shieldedAddress,
      direction: input.build.direction,
      mca: input.build.mca
    })
  }

  await input.onStatus?.('bridging')
  let approve = input.build.approve
  let transaction = input.build.transaction
  let zcashTransfer = input.build.zcashTransfer
  if (input.build.omniTradeMessage) {
    const signed = await signFourMemeReceivingPayload({
      keyDomainId: input.keyDomainId,
      accountIndex: input.accountIndex,
      addressIndex: input.addressIndex,
      kind: 'message',
      message: input.build.omniTradeMessage
    })
    if (!signed.signature) throw new Error('Four.meme signing failed')
    const finalized = await finalizeFourMemeOmniTrade({
      signature: signed.signature,
      messageToSign: input.build.omniTradeMessage,
      amount: input.build.amount
    })
    approve = finalized.approve ?? approve
    transaction = finalized.transaction ?? transaction
    zcashTransfer = finalized.zcashTransfer ?? zcashTransfer
  }

  let transactionHash: string | undefined
  if (approve && input.build.direction === 'shield') {
    if (approve.to.toLowerCase() !== FOUR_MEME_BSC_ZEC) {
      throw new Error('Shield approve token does not match Binance-Peg ZEC.')
    }
    transactionHash = await signAndBroadcastReceivingTx({
      rpc,
      keyDomainId: input.keyDomainId,
      accountIndex: input.accountIndex,
      addressIndex: input.addressIndex,
      receivingAddress: input.receivingAddress,
      tx: approve,
      label: 'approve'
    })
  }

  if (transaction && input.build.direction === 'shield') {
    transactionHash = await signAndBroadcastReceivingTx({
      rpc,
      keyDomainId: input.keyDomainId,
      accountIndex: input.accountIndex,
      addressIndex: input.addressIndex,
      receivingAddress: input.receivingAddress,
      tx: transaction,
      label: 'transaction'
    })
  }

  if (input.build.typedDataJson && input.build.direction === 'shield') {
    await signFourMemeReceivingPayload({
      keyDomainId: input.keyDomainId,
      accountIndex: input.accountIndex,
      addressIndex: input.addressIndex,
      kind: 'typed-data',
      typedDataJson: input.build.typedDataJson
    })
  }

  if (input.build.direction === 'unshield') {
    if (transaction) {
      transactionHash = await signAndBroadcastReceivingTx({
        rpc,
        keyDomainId: input.keyDomainId,
        accountIndex: input.accountIndex,
        addressIndex: input.addressIndex,
        receivingAddress: input.receivingAddress,
        tx: transaction,
        label: 'transaction'
      })
    }
    if (zcashTransfer) {
      if (zcashTransfer.amount !== input.build.amount) {
        throw new Error('Shield amount does not match the approved build.')
      }
      transactionHash = await sendShieldedUnshield({
        keyDomainId: input.keyDomainId,
        accountId: input.accountId,
        accountIndex: input.accountIndex,
        to: zcashTransfer.to,
        amount: zcashTransfer.amount
      })
    }
  }

  return transactionHash ? { transactionHash } : {}
}
