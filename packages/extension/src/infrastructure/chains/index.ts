import type { ChainModule, ChainModuleFamily } from '@/core/chains/module'
import { bitcoinChainModule } from './bitcoin/module'
import { evmChainModule } from './evm/module'
import { nearChainModule } from './near/module'
import { solanaChainModule } from './solana/module'
import { zcashChainModule } from './zcash/module'

export const CHAIN_MODULES = Object.freeze({
  bitcoin: bitcoinChainModule,
  evm: evmChainModule,
  near: nearChainModule,
  solana: solanaChainModule,
  zcash: zcashChainModule
} satisfies Readonly<Record<ChainModuleFamily, ChainModule>>)
