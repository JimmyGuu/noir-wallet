import type { Network } from '@/types'
import { CHAIN_CONFIGS } from '@/config/chains'
import { bitcoinChain } from '@/config/chains/bitcoin'
import {
  evmChain,
  evmProductNetwork,
  getEvmAssetDefinitions,
  getEvmNetworkConfigs,
  type EvmNetworkConfig
} from '@/config/chains/evm'
import {
  getNearNetworkConfigs,
  nearChain,
  nearProductNetwork,
  type NearNetworkConfig
} from '@/config/chains/near'
import {
  getSolanaNetworkConfigs,
  solanaChain,
  solanaProductNetwork,
  type SolanaNetworkConfig
} from '@/config/chains/solana'
import type { ProductChainNetwork } from '@/config/chains/types'
import type { AssetDefinitionInput } from './asset-registry'
import type { ChainCapabilities } from './capabilities'
import { BITCOIN_CHAIN_IDS, ZCASH_CHAIN_IDS } from './chain-ids'
import {
  createChainRegistry,
  type ChainDefinitionInput,
  type ChainRegistry
} from './chain-registry'

function defineProductChain(
  chain: {
    readonly family: ChainDefinitionInput['family']
    readonly featureFlag: ChainDefinitionInput['featureFlag']
  },
  network: ProductChainNetwork,
  capabilities: ChainCapabilities
): ChainDefinitionInput {
  return {
    id: network.id,
    family: chain.family,
    network: { kind: network.kind, name: network.name },
    displayName: network.displayName,
    featureFlag: chain.featureFlag,
    capabilities: {
      address: {
        ...capabilities.address,
        addressSchemes: [...capabilities.address.addressSchemes],
        derivationSchemes: [...capabilities.address.derivationSchemes]
      },
      signing: {
        ...capabilities.signing,
        transactionFormats: [...capabilities.signing.transactionFormats],
        messageFormats: [...capabilities.signing.messageFormats]
      },
      transaction: {
        ...capabilities.transaction,
        actions: [...capabilities.transaction.actions]
      }
    }
  }
}

export function getEvmChainDefinition(config: EvmNetworkConfig): ChainDefinitionInput {
  return defineProductChain(evmChain, evmProductNetwork(config), evmChain.availableCapabilities)
}

export function getSolanaWaitingChainDefinition(config: SolanaNetworkConfig): ChainDefinitionInput {
  return defineProductChain(
    solanaChain,
    solanaProductNetwork(config),
    solanaChain.waitingCapabilities
  )
}

export function getSolanaWaitingChainDefinitions(): readonly ChainDefinitionInput[] {
  return Object.freeze(getSolanaNetworkConfigs().map(getSolanaWaitingChainDefinition))
}

export function getSolanaBetaChainDefinition(config: SolanaNetworkConfig): ChainDefinitionInput {
  return defineProductChain(
    solanaChain,
    solanaProductNetwork(config),
    solanaChain.availableCapabilities
  )
}

export function getNearWaitingChainDefinition(config: NearNetworkConfig): ChainDefinitionInput {
  return defineProductChain(nearChain, nearProductNetwork(config), nearChain.waitingCapabilities)
}

export function getNearWaitingChainDefinitions(): readonly ChainDefinitionInput[] {
  return Object.freeze(getNearNetworkConfigs().map(getNearWaitingChainDefinition))
}

export function getNearBetaChainDefinition(config: NearNetworkConfig): ChainDefinitionInput {
  return defineProductChain(nearChain, nearProductNetwork(config), nearChain.availableCapabilities)
}

export function getEvmBitcoinChainDefinitions(network: Network): readonly ChainDefinitionInput[] {
  return Object.freeze([
    ...getEvmNetworkConfigs(network).map(getEvmChainDefinition),
    ...bitcoinChain
      .initialProductNetworks(network)
      .map(item => defineProductChain(bitcoinChain, item, bitcoinChain.availableCapabilities))
  ])
}

export function getInitialProductChainDefinitions(
  network: Network,
  additionalEvmNetworks: readonly EvmNetworkConfig[] = []
): readonly ChainDefinitionInput[] {
  return Object.freeze(
    CHAIN_CONFIGS.flatMap(chain => {
      const networks =
        chain.family === 'evm'
          ? [
              ...chain.initialProductNetworks(network),
              ...additionalEvmNetworks.map(evmProductNetwork)
            ]
          : chain.initialProductNetworks(network)
      return networks.map(item => defineProductChain(chain, item, chain.availableCapabilities))
    })
  )
}

export function createEvmBitcoinChainRegistry(network: Network): ChainRegistry {
  return createChainRegistry(getEvmBitcoinChainDefinitions(network))
}

export function createInitialProductChainRegistry(
  network: Network,
  additionalEvmNetworks: readonly EvmNetworkConfig[] = []
): ChainRegistry {
  return createChainRegistry(getInitialProductChainDefinitions(network, additionalEvmNetworks))
}

/** Built-in EVM chains are already in the product registry. Passing them again duplicates eip155:1. */
export function selectAdditionalEvmNetworks(
  network: Network,
  evmNetworks: readonly EvmNetworkConfig[]
): readonly EvmNetworkConfig[] {
  const seen = new Set(getEvmNetworkConfigs(network).map(item => item.chainId))
  const additional: EvmNetworkConfig[] = []
  for (const item of evmNetworks) {
    if (seen.has(item.chainId)) continue
    seen.add(item.chainId)
    additional.push(item)
  }
  return Object.freeze(additional)
}

export function getZcashChainId(network: Network): string {
  return ZCASH_CHAIN_IDS[network]
}

export function getBitcoinChainId(network: Network): string {
  return BITCOIN_CHAIN_IDS[network]
}

export function getBundledEvmAssetDefinitions(network: Network): readonly AssetDefinitionInput[] {
  return Object.freeze(evmChain.bundledAssets(network))
}

const starterEvmAssets = getBundledEvmAssetDefinitions('mainnet')
export const MAINNET_STARTER_PORTFOLIO_ASSET_IDS = Object.freeze([
  `${ZCASH_CHAIN_IDS.mainnet}/slip44:133`,
  ...[
    ['eip155:56', 'BNB'],
    ['eip155:1', 'ETH'],
    ['eip155:56', 'USDC'],
    ['eip155:56', 'USDT'],
    ['eip155:1', 'USDC'],
    ['eip155:1', 'USDT'],
    ['eip155:42161', 'ETH'],
    ['eip155:8453', 'ETH'],
    ['eip155:137', 'WETH']
  ].map(([chainId, symbol]) => {
    const asset = starterEvmAssets.find(
      item => item.chainId === chainId && item.metadata.symbol === symbol
    )
    if (!asset) throw new Error(`Unknown starter portfolio asset: ${chainId} ${symbol}`)
    return `${asset.chainId}/${asset.namespace}:${asset.reference.toLowerCase()}`
  })
])

export function getBundledBitcoinAssetDefinitions(
  network: Network
): readonly AssetDefinitionInput[] {
  return Object.freeze(bitcoinChain.bundledAssets(network))
}

export function getBundledInitialProductAssetDefinitions(
  network: Network,
  additionalEvmNetworks: readonly EvmNetworkConfig[] = []
): readonly AssetDefinitionInput[] {
  return Object.freeze(
    CHAIN_CONFIGS.flatMap(chain =>
      chain.family === 'evm'
        ? [
            ...chain.bundledAssets(network),
            ...additionalEvmNetworks.flatMap(getEvmAssetDefinitions)
          ]
        : chain.bundledAssets(network)
    )
  )
}
