import type { Network } from '@/types'

export type { NetworkConfig } from './chains/zcash'
export { getZcashTestnetExplorerUrl, NETWORKS } from './chains/zcash'
export type { BitcoinNetworkConfig } from './chains/bitcoin'
export { BITCOIN_NETWORKS, getBitcoinNetworkConfig } from './chains/bitcoin'
export type { SolanaCluster, SolanaNetworkConfig } from './chains/solana'
export { getSolanaNetworkConfig, getSolanaNetworkConfigs, SOLANA_NETWORKS } from './chains/solana'
export type { NearNetwork, NearNetworkConfig } from './chains/near'
export { getNearNetworkConfig, getNearNetworkConfigs, NEAR_NETWORKS } from './chains/near'
export type { EvmNetworkConfig, EvmNetworkIdentity } from './chains/evm'
export {
  BUILTIN_EVM_NETWORKS,
  EVM_NETWORKS,
  findBuiltinEvmNetworkConfig,
  getEvmAnkrHistoryBlockchain,
  getEvmNetworkConfig,
  getEvmNetworkConfigs,
  getKnownEvmNetworkIdentities,
  getRetiredEvmNetworkIdentities
} from './chains/evm'

export const BUILD_DEFAULT_NETWORK: Network = (
  typeof __NETWORK_MODE__ === 'string' && __NETWORK_MODE__ === 'testnet' ? 'testnet' : 'mainnet'
) as Network
