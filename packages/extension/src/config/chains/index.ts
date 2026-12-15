import { bitcoinChain } from './bitcoin'
import { evmChain } from './evm'
import { nearChain } from './near'
import { solanaChain } from './solana'
import { zcashChain } from './zcash'
import type { ChainConfig } from './types'

export { bitcoinChain, evmChain, nearChain, solanaChain, zcashChain }

export const CHAIN_CONFIGS = Object.freeze([
  zcashChain,
  evmChain,
  bitcoinChain,
  solanaChain,
  nearChain
] as const satisfies readonly ChainConfig[])
