import { requireSuccessfulTransfer } from '@/core/zcash/transfer-result'
import { NEAR_NETWORKS } from '@/config/networks'
import { createConfiguredNearRpcClient } from '@/infrastructure/chains/near'
import { backgroundZcashWalletRuntime } from '../zcash-wallet-runtime'
import { signFourMemeReceivingPayload } from './keyring'
import { finalizeFourMemeOmniTrade } from './finalize'
import { FOUR_MEME_BSC_ZEC, FOUR_MEME_BSC_ZEC_DECIMALS } from './origin'
import type { FourMemeBscRpc } from './bsc'
import type { FourMemeMcaBuild, FourMemeUnsignedTx } from './digest'
import type { FourMemeDirection } from './store'

const MCA_ACCOUNT_MANAGER = 'multica.near'
const MCA_FEE_TOKEN_ID = 'zec.omft.near'
const OMNI_TRADE_QUOTE_URL = 'https://api.rhea.finance/crosschain/swap/quote'
const OMNI_TRADE_BUILD_URL = 'https://api.rhea.finance/crosschain/swap/swap'
const ZCASH_DECIMALS = 8

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function readTx(value: unknown): FourMemeUnsignedTx | undefined {
  const record = asRecord(value)
  if (!record || typeof record.to !== 'string' || typeof record.data !== 'string') return undefined
  return Object.freeze({
    to: record.to,
    data: record.data,
    value: typeof record.value === 'string' ? record.value : '0',
    ...(typeof record.from === 'string' ? { from: record.from } : {})
  })
}

function nearRpc() {
  return createConfiguredNearRpcClient({
    chainId: NEAR_NETWORKS.mainnet.chainId,
    rpcUrl: NEAR_NETWORKS.mainnet.rpcUrl
  })
}

function mcaWallet(identityKey: string) {
  return { EVM: identityKey.replace(/^0x/i, '').toLowerCase() }
}

export async function readFourMemeMcaAccount(identityKey: string): Promise<string | null> {
  const result = await nearRpc().viewFunction(
    MCA_ACCOUNT_MANAGER,
    'get_mca_by_wallet',
    { wallet: mcaWallet(identityKey) },
    { finality: 'final' }
  )
  return typeof result === 'string' && result.length > 0 ? result : null
}

async function readCreateMcaFee(feeTokenId: string): Promise<string> {
  const result = await nearRpc().viewFunction(
    MCA_ACCOUNT_MANAGER,
    'get_create_mca_fee',
    { token_id: feeTokenId },
    { finality: 'final' }
  )
  if (typeof result !== 'string' || !/^\d+$/.test(result)) {
    throw new Error('MCA creation fee is unavailable.')
  }
  return result
}

async function readFeeTokenDecimals(feeTokenId: string): Promise<number> {
  try {
    const metadata = await nearRpc().viewFunction(
      feeTokenId,
      'ft_metadata',
      {},
      { finality: 'final' }
    )
    const decimals = asRecord(metadata)?.decimals
    if (typeof decimals === 'number' && Number.isSafeInteger(decimals) && decimals >= 0) {
      return decimals
    }
  } catch {
    // Fall back to ZEC precision when metadata is unavailable.
  }
  return ZCASH_DECIMALS
}

function scaleAmount(amount: string, fromDecimals: number, toDecimals: number): string {
  const raw = BigInt(amount)
  if (toDecimals === fromDecimals) return raw.toString()
  if (toDecimals > fromDecimals) return (raw * 10n ** BigInt(toDecimals - fromDecimals)).toString()
  const divisor = 10n ** BigInt(fromDecimals - toDecimals)
  return ((raw + divisor - 1n) / divisor).toString()
}

async function postJson(url: string, body: unknown): Promise<unknown> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  })
  const parsed: unknown = await response.json().catch(() => null)
  if (!response.ok) throw new Error('MCA setup funding is unavailable.')
  const envelope = asRecord(parsed)
  return envelope && 'data' in envelope ? envelope.data : parsed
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

async function signAndBroadcast(input: {
  rpc: FourMemeBscRpc
  keyDomainId: string
  accountIndex: number
  addressIndex: number
  from: string
  tx: FourMemeUnsignedTx
}): Promise<string> {
  if (input.tx.from && input.tx.from.toLowerCase() !== input.from.toLowerCase()) {
    throw new Error('MCA funding sender does not match the locked receiving address.')
  }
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
  if (!signed.signedTransaction) throw new Error('MCA funding signing failed')
  const hash = await input.rpc.broadcastRawTransaction(signed.signedTransaction)
  await waitForReceipt(input.rpc, hash)
  return hash
}

async function sendShieldedFee(input: {
  keyDomainId: string
  accountId: string
  accountIndex: number
  to: string
  amount: string
}): Promise<void> {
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
  requireSuccessfulTransfer(result)
}

function extractExecution(build: unknown): {
  approve?: FourMemeUnsignedTx
  transaction?: FourMemeUnsignedTx
  omniTradeMessage?: string
  zcashTransfer?: { to: string; amount: string }
} {
  const raw = asRecord(build) ?? {}
  const data = asRecord(raw.data) ?? raw
  const execution = asRecord(data.execution) ?? data
  const signing = asRecord(data.mcaSigning) ?? asRecord(raw.mcaSigning)
  const approve =
    execution.approval && typeof execution.approval === 'object'
      ? readTx((execution.approval as { tx?: unknown }).tx)
      : readTx(asRecord(data.approve)?.tx ?? data.approve)
  const transaction =
    execution.kind === 'evm-transaction' ? readTx(execution.tx) : readTx(data.tx ?? execution.tx)
  const zcash =
    execution.kind === 'zcash-transfer' && typeof execution.depositAddress === 'string'
      ? execution.depositAddress
      : typeof data.depositAddress === 'string'
        ? data.depositAddress
        : undefined
  return {
    ...(approve ? { approve } : {}),
    ...(transaction ? { transaction } : {}),
    ...(typeof signing?.messageToSign === 'string'
      ? { omniTradeMessage: signing.messageToSign }
      : {}),
    ...(zcash ? { zcashTransfer: { to: zcash, amount: '' } } : {})
  }
}

async function fundMcaCreation(input: {
  rpc: FourMemeBscRpc
  keyDomainId: string
  accountId: string
  accountIndex: number
  addressIndex: number
  receivingAddress: string
  shieldedAddress: string
  direction: FourMemeDirection
  feeAmount: string
  feeTokenId: string
  customRecipientMsg: string
}): Promise<void> {
  const feeDecimals = await readFeeTokenDecimals(input.feeTokenId)
  const sourceDecimals = input.direction === 'shield' ? FOUR_MEME_BSC_ZEC_DECIMALS : ZCASH_DECIMALS
  const amountIn = scaleAmount(input.feeAmount, feeDecimals, sourceDecimals)
  const quoteBody = {
    enableOmniTrade: false,
    fromChain: input.direction === 'shield' ? '56' : 'zcash',
    toChain: 'near',
    tokenIn: input.direction === 'shield' ? FOUR_MEME_BSC_ZEC : 'zec',
    tokenOut: input.feeTokenId,
    amountIn,
    slippage: 50,
    sender: input.direction === 'shield' ? input.receivingAddress : input.shieldedAddress,
    recipient: MCA_ACCOUNT_MANAGER,
    customRecipientMsg: input.customRecipientMsg
  }
  const quote = asRecord(await postJson(OMNI_TRADE_QUOTE_URL, quoteBody))
  if (!quote) throw new Error('MCA setup funding is unavailable.')
  const best = asRecord(quote.bestQuote) ?? quote
  const build = await postJson(OMNI_TRADE_BUILD_URL, {
    ...quoteBody,
    router: typeof best.router === 'string' ? best.router : 'omnibridge',
    expectedOut: typeof best.amountOut === 'string' ? best.amountOut : input.feeAmount,
    minAmountOut: typeof best.minAmountOut === 'string' ? best.minAmountOut : input.feeAmount,
    preSwap: best.preSwap ?? null,
    bridge: best.bridge ?? null,
    ...(typeof best.quoteId === 'string' ? { quoteId: best.quoteId } : {}),
    customRecipientMsg: input.customRecipientMsg
  })
  let execution = extractExecution(build)
  if (execution.omniTradeMessage) {
    const signed = await signFourMemeReceivingPayload({
      keyDomainId: input.keyDomainId,
      accountIndex: input.accountIndex,
      addressIndex: input.addressIndex,
      kind: 'message',
      message: execution.omniTradeMessage
    })
    if (!signed.signature) throw new Error('MCA funding signing failed')
    const finalized = await finalizeFourMemeOmniTrade({
      signature: signed.signature,
      messageToSign: execution.omniTradeMessage,
      amount: amountIn
    })
    execution = {
      ...(finalized.approve ? { approve: finalized.approve } : {}),
      ...(finalized.transaction ? { transaction: finalized.transaction } : {}),
      ...(finalized.zcashTransfer ? { zcashTransfer: finalized.zcashTransfer } : {})
    }
  }
  if (execution.approve && input.direction === 'shield') {
    await signAndBroadcast({
      rpc: input.rpc,
      keyDomainId: input.keyDomainId,
      accountIndex: input.accountIndex,
      addressIndex: input.addressIndex,
      from: input.receivingAddress,
      tx: execution.approve
    })
  }
  if (execution.transaction && input.direction === 'shield') {
    await signAndBroadcast({
      rpc: input.rpc,
      keyDomainId: input.keyDomainId,
      accountIndex: input.accountIndex,
      addressIndex: input.addressIndex,
      from: input.receivingAddress,
      tx: execution.transaction
    })
    return
  }
  if (execution.zcashTransfer) {
    const amount =
      execution.zcashTransfer.amount && execution.zcashTransfer.amount.length > 0
        ? execution.zcashTransfer.amount
        : scaleAmount(amountIn, sourceDecimals, ZCASH_DECIMALS)
    await sendShieldedFee({
      keyDomainId: input.keyDomainId,
      accountId: input.accountId,
      accountIndex: input.accountIndex,
      to: execution.zcashTransfer.to,
      amount
    })
    return
  }
  throw new Error('MCA setup funding is unavailable.')
}

async function waitForMca(identityKey: string): Promise<string> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const account = await readFourMemeMcaAccount(identityKey)
    if (account) return account
    await new Promise(resolve => setTimeout(resolve, 2_000))
  }
  throw new Error('MCA binding was not confirmed.')
}

/** Create the receiving-address MCA when Privacy Mode still needs an account. */
export async function ensureFourMemeMca(input: {
  readonly rpc: FourMemeBscRpc
  readonly keyDomainId: string
  readonly accountId: string
  readonly accountIndex: number
  readonly addressIndex: number
  readonly receivingAddress: string
  readonly shieldedAddress: string
  readonly direction: FourMemeDirection
  readonly mca: FourMemeMcaBuild
}): Promise<void> {
  const identityKey = (input.mca.identityKey ?? input.receivingAddress).toLowerCase()
  if (await readFourMemeMcaAccount(identityKey)) return
  const feeTokenId = input.mca.feeTokenId ?? MCA_FEE_TOKEN_ID
  const feeAmount = input.mca.feeAmount ?? (await readCreateMcaFee(feeTokenId))
  const messageToSign = input.mca.messageToSign ?? JSON.stringify([mcaWallet(identityKey)])
  const signed = await signFourMemeReceivingPayload({
    keyDomainId: input.keyDomainId,
    accountIndex: input.accountIndex,
    addressIndex: input.addressIndex,
    kind: 'message',
    message: messageToSign
  })
  if (!signed.signature) throw new Error('MCA creation signing failed')
  const customRecipientMsg = JSON.stringify({
    w: [mcaWallet(identityKey)],
    b: { r: 'BurrowRegisterAndSupply' },
    s: [signed.signature.replace(/^0x/i, '')]
  })
  await fundMcaCreation({
    rpc: input.rpc,
    keyDomainId: input.keyDomainId,
    accountId: input.accountId,
    accountIndex: input.accountIndex,
    addressIndex: input.addressIndex,
    receivingAddress: input.receivingAddress,
    shieldedAddress: input.shieldedAddress,
    direction: input.direction,
    feeAmount,
    feeTokenId,
    customRecipientMsg
  })
  await waitForMca(identityKey)
}
