import { FOUR_MEME_BSC_ZEC } from './origin'
import type { FourMemeUnsignedTx } from './execute'

const OMNI_TRADE_FINALIZE_URL = 'https://api.rhea.finance/crosschain/swap/omnitrade/finalize'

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

export interface FourMemeFinalizedExecution {
  readonly approve?: FourMemeUnsignedTx
  readonly transaction?: FourMemeUnsignedTx
  readonly zcashTransfer?: { readonly to: string; readonly amount: string }
}

/**
 * Omni Trade Privacy Mode builds return a message to sign, not a broadcastable
 * transaction. After the wallet signs, finalize produces the source-chain payload.
 */
export async function finalizeFourMemeOmniTrade(input: {
  readonly signature: string
  readonly messageToSign: string
  readonly amount: string
}): Promise<FourMemeFinalizedExecution> {
  const signature = input.signature.replace(/^0x/i, '')
  const response = await fetch(OMNI_TRADE_FINALIZE_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      signature,
      mcaSigning: { messageToSign: input.messageToSign }
    })
  })
  const parsed: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error('Privacy Mode execution failed.')
  }
  const envelope = asRecord(parsed)
  const data = envelope && 'data' in envelope ? envelope.data : parsed
  const wrapped = asRecord(data)
  const txSource = wrapped && 'tx' in wrapped ? wrapped.tx : data
  const approveSource = wrapped && 'approve' in wrapped ? wrapped.approve : undefined
  const approveRecord = asRecord(approveSource)
  const approve = readTx(approveRecord?.tx ?? approveSource)
  const transaction = readTx(txSource)
  const zcash = asRecord(txSource)
  const zcashTransfer =
    zcash && typeof zcash.depositAddress === 'string'
      ? Object.freeze({ to: zcash.depositAddress, amount: input.amount })
      : undefined
  if (approve && approve.to.toLowerCase() !== FOUR_MEME_BSC_ZEC) {
    throw new Error('Shield approve token does not match Binance-Peg ZEC.')
  }
  if (!transaction && !zcashTransfer) {
    throw new Error('Privacy Mode execution failed.')
  }
  return Object.freeze({
    ...(approve ? { approve } : {}),
    ...(transaction ? { transaction } : {}),
    ...(zcashTransfer ? { zcashTransfer } : {})
  })
}
