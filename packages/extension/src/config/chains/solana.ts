import type { ChainCapabilities } from '../../core/chains/registry/capabilities'
import type {
  BundledAssetDefinition,
  ChainConfig,
  ChainExplorerAlternative,
  ProductChainNetwork,
  WalletNetwork as Network
} from './types'

export const SOLANA_CHAIN_FEATURE_FLAG = 'chain.solana' as const

export const SOLANA_DEFAULT_RPC = {
  mainnet: { id: 'delta', label: 'Delta', url: 'https://solana.deltarpc.com/' },
  devnet: { id: 'official', label: 'Official', url: 'https://api.devnet.solana.com' },
  testnet: { id: 'official', label: 'Official', url: 'https://api.testnet.solana.com' }
} as const

export type SolanaCluster = 'mainnet' | 'devnet' | 'testnet'

export interface SolanaNetworkConfig {
  readonly cluster: SolanaCluster
  readonly clusterName: 'mainnet-beta' | 'devnet' | 'testnet'
  readonly chainId: `solana:${string}`
  readonly displayName: string
  readonly rpcUrl: string
  readonly explorerUrl: string
  readonly genesisHash: string
}

export const SOLANA_NETWORKS = Object.freeze({
  mainnet: Object.freeze({
    cluster: 'mainnet',
    clusterName: 'mainnet-beta',
    chainId: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
    displayName: 'Solana',
    rpcUrl: SOLANA_DEFAULT_RPC.mainnet.url,
    explorerUrl: 'https://solscan.io',
    genesisHash: '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'
  }),
  devnet: Object.freeze({
    cluster: 'devnet',
    clusterName: 'devnet',
    chainId: 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1',
    displayName: 'Solana Devnet',
    rpcUrl: SOLANA_DEFAULT_RPC.devnet.url,
    explorerUrl: 'https://solscan.io?cluster=devnet',
    genesisHash: 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG'
  }),
  testnet: Object.freeze({
    cluster: 'testnet',
    clusterName: 'testnet',
    chainId: 'solana:4uhcVJyU9pJkvQyS88uRDiswHXSCkY3z',
    displayName: 'Solana Testnet',
    rpcUrl: SOLANA_DEFAULT_RPC.testnet.url,
    explorerUrl: 'https://solscan.io?cluster=testnet',
    genesisHash: '4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY'
  })
} as const satisfies Record<SolanaCluster, SolanaNetworkConfig>)

export function getSolanaNetworkConfig(cluster: SolanaCluster): SolanaNetworkConfig {
  return SOLANA_NETWORKS[cluster]
}

export function getSolanaNetworkConfigs(): readonly SolanaNetworkConfig[] {
  return Object.freeze([SOLANA_NETWORKS.mainnet, SOLANA_NETWORKS.devnet, SOLANA_NETWORKS.testnet])
}

export const SOLANA_EXPLORER_ALTERNATIVES: Readonly<
  Record<string, readonly ChainExplorerAlternative[]>
> = {
  [SOLANA_NETWORKS.mainnet.chainId]: [
    { label: 'Solana Explorer', baseUrl: 'https://explorer.solana.com', transactionPath: 'tx' }
  ],
  [SOLANA_NETWORKS.devnet.chainId]: [
    { label: 'Solana Explorer', baseUrl: 'https://explorer.solana.com', transactionPath: 'tx' }
  ]
}

const solanaWaitingCapabilities = {
  address: {
    status: 'waiting',
    addressSchemes: [],
    derivationSchemes: [],
    supportsRotation: false,
    supportsChange: false
  },
  signing: { status: 'waiting', transactionFormats: [], messageFormats: [] },
  transaction: { status: 'waiting', model: 'account', actions: [] }
} satisfies ChainCapabilities

const solanaAvailableCapabilities = {
  address: {
    status: 'available',
    addressSchemes: ['solana'],
    derivationSchemes: ['slip10', 'imported'],
    supportsRotation: false,
    supportsChange: false
  },
  signing: { status: 'available', transactionFormats: ['legacy'], messageFormats: [] },
  transaction: {
    status: 'available',
    model: 'account',
    actions: ['native-transfer', 'token-transfer']
  }
} satisfies ChainCapabilities

export function solanaProductNetwork(config: SolanaNetworkConfig): ProductChainNetwork {
  return {
    id: config.chainId,
    kind: config.cluster,
    name: config.clusterName,
    displayName: config.displayName
  }
}

function solanaWalletCluster(network: Network): 'mainnet' | 'devnet' {
  return network === 'mainnet' ? 'mainnet' : 'devnet'
}

export const solanaChain = {
  family: 'solana',
  aliases: [],
  featureFlag: SOLANA_CHAIN_FEATURE_FLAG,
  defaultEnabled: false,
  icons: {
    sol: { file: 'solana.svg' },
    solana: { file: 'solana.svg' }
  },
  availableCapabilities: solanaAvailableCapabilities,
  waitingCapabilities: solanaWaitingCapabilities,
  initialProductNetworks(network: Network) {
    return [solanaProductNetwork(SOLANA_NETWORKS[solanaWalletCluster(network)])]
  },
  bundledAssets(network: Network): readonly BundledAssetDefinition[] {
    return [
      {
        chainId: SOLANA_NETWORKS[solanaWalletCluster(network)].chainId,
        namespace: 'slip44',
        reference: '501',
        kind: 'native',
        metadata: {
          name: 'Solana',
          symbol: 'SOL',
          decimals: 9
        },
        source: 'bundled',
        verification: 'trusted'
      }
    ]
  }
} satisfies ChainConfig
