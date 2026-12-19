import type { GasStationChain } from '../api/endpoints'
import { calculateGasFunding, validateGasFundingRange } from './requirement'

/** An operation adapter supplies chain-specific fees, never signing material. */
export interface GasStationOperation {
  readonly scope: string
  readonly chain: string
  readonly chainId: string
  readonly sourceAddress: string | null
  readonly nativeBalance: string
  readonly nativePrincipal: string
  readonly maximumNetworkFee: string | null
  readonly feeLoading: boolean
  readonly supported: boolean
  readonly feeKey: string
}

export type GasStationOperationInput = Omit<GasStationOperation, 'chain' | 'supported'>

const evmGasChains: Readonly<Record<string, string>> = {
  'eip155:1': 'eth',
  'eip155:56': 'bnb',
  'eip155:42161': 'arb',
  'eip155:137': 'pol'
}

/** Quote preview identity. `GET /gas-station/quote` takes only the chain and amount. */
export interface GasStationQuoteTarget {
  readonly chain: string
  readonly amount: string | null
  readonly feeLoading: boolean
  readonly supported: boolean
}

export function createGasStationQuote(input: {
  readonly chainId: string
  readonly amount: string | null
  readonly feeLoading: boolean
}): GasStationQuoteTarget {
  const chain = evmGasChains[input.chainId] ?? ''
  return { chain, amount: input.amount, feeLoading: input.feeLoading, supported: Boolean(chain) }
}

/** OP Stack chains need an L1 data-fee estimate before they can be offered here. */
export function createGasStationOperation(input: GasStationOperationInput): GasStationOperation {
  const chain = evmGasChains[input.chainId] ?? ''
  return { ...input, chain, supported: Boolean(chain) }
}

export function resolveGasStationFunding(
  chains: readonly GasStationChain[],
  operation: GasStationOperation
): { chain: GasStationChain; amount: string } | null {
  if (
    !operation.supported ||
    !operation.sourceAddress ||
    operation.feeLoading ||
    operation.maximumNetworkFee === null
  )
    return null
  const chain = chains.find(
    candidate =>
      candidate.chain === operation.chain &&
      candidate.gas_enabled &&
      (candidate.chain_family !== 'evm' || operation.chainId === `eip155:${candidate.chain_id}`)
  )
  if (!chain) return null
  const amount = calculateGasFunding({
    nativeBalance: operation.nativeBalance,
    nativePrincipal: operation.nativePrincipal,
    maximumNetworkFee: operation.maximumNetworkFee
  })
  if (amount === '0') return null
  if (!validateGasFundingRange(amount, chain.gas_min_amount, chain.gas_max_amount)) return null
  return { chain, amount }
}
