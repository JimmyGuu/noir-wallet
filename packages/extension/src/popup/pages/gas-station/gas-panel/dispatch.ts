import { createGasStationQuote } from './operation'

/** Solana and NEAR join this lookup when their fee adapters exist. */
export type GasStationFamily = 'evm' | 'solana' | 'near'

export interface GasStationTransactionSupport {
  readonly chainId?: string | null
  readonly family?: string | null
  readonly sourceDomain?: string | null
}

export function resolveGasStationFamily(chainId: string): GasStationFamily | null {
  if (!chainId.startsWith('eip155:')) return null
  return createGasStationQuote({ chainId, amount: null, feeLoading: false }).supported
    ? 'evm'
    : null
}

/** Shield routes settle through NEAR Intents, so the wallet never broadcasts a Gas Station fee payment. */
export function supportsGasStation(transaction: GasStationTransactionSupport): boolean {
  if (!transaction.chainId) return false
  if (transaction.family != null && transaction.family !== 'evm') return false
  if (transaction.sourceDomain === 'shield') return false
  return resolveGasStationFamily(transaction.chainId) !== null
}

export function defaultGasPayer(input: {
  readonly priority: boolean
  readonly supported: boolean
}): 'token' | 'station' {
  return input.priority && input.supported ? 'station' : 'token'
}
