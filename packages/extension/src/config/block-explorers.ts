import { BITCOIN_EXPLORER_ALTERNATIVES } from './chains/bitcoin'
import { EVM_EXPLORER_ALTERNATIVES } from './chains/evm'
import { NEAR_EXPLORER_ALTERNATIVES } from './chains/near'
import { SOLANA_EXPLORER_ALTERNATIVES } from './chains/solana'
import { ZCASH_BLOCK_EXPLORER_OPTIONS, ZCASH_DEFAULT_BLOCK_EXPLORER_ID } from './chains/zcash'
import type { ChainExplorerAlternative } from './chains/types'

export type BlockExplorerChain = 'zcash'
export type ZcashBlockExplorerId = 'blockchair' | 'zcashexplorer'
export type BlockExplorerId = ZcashBlockExplorerId

export interface BlockExplorerOption {
  id: BlockExplorerId
  label: string
  baseUrl: string
  transactionPath: string
}

export interface BlockExplorerGroup {
  chain: BlockExplorerChain
  label: string
  iconChain: string
  options: BlockExplorerOption[]
}

export type BlockExplorerPreferences = Record<BlockExplorerChain, BlockExplorerId>

export const DEFAULT_BLOCK_EXPLORER_PREFERENCES: BlockExplorerPreferences = {
  zcash: ZCASH_DEFAULT_BLOCK_EXPLORER_ID
}

export const BLOCK_EXPLORER_GROUPS: BlockExplorerGroup[] = [
  {
    chain: 'zcash',
    label: 'Zcash',
    iconChain: 'zec',
    options: [...ZCASH_BLOCK_EXPLORER_OPTIONS]
  }
]

export const CHAIN_BLOCK_EXPLORER_ALTERNATIVES: Readonly<
  Record<string, readonly ChainExplorerAlternative[]>
> = {
  ...BITCOIN_EXPLORER_ALTERNATIVES,
  ...SOLANA_EXPLORER_ALTERNATIVES,
  ...NEAR_EXPLORER_ALTERNATIVES,
  ...EVM_EXPLORER_ALTERNATIVES
}
