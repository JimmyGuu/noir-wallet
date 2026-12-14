import type { ChainCapabilities } from '../../core/chains/registry/capabilities'
import type {
  BundledAssetDefinition,
  ChainConfig,
  ChainExplorerAlternative,
  ProductChainNetwork,
  WalletNetwork as Network
} from './types'

export const NEAR_CHAIN_FEATURE_FLAG = 'chain.near' as const

export const NEAR_DEFAULT_RPC = {
  mainnet: { id: 'fastnear', label: 'Fastnear', url: 'https://free.rpc.fastnear.com' },
  testnet: { id: 'official', label: 'Official', url: 'https://rpc.testnet.near.org' }
} as const

export type NearNetwork = 'mainnet' | 'testnet'

export interface NearNetworkConfig {
  readonly network: NearNetwork
  readonly chainId: `near:${NearNetwork}`
  readonly displayName: string
  readonly rpcUrl: string
  readonly explorerUrl: string
  readonly genesisHash: string
  readonly genesisHeight: number
  readonly genesisTime: string
}

export const NEAR_NETWORKS = Object.freeze({
  mainnet: Object.freeze({
    network: 'mainnet',
    chainId: 'near:mainnet',
    displayName: 'NEAR',
    rpcUrl: NEAR_DEFAULT_RPC.mainnet.url,
    explorerUrl: 'https://nearblocks.io',
    genesisHash: 'EPnLgE7iEq9s7yTkos96M3cWymH5avBAPm3qx3NXqR8H',
    genesisHeight: 9_820_210,
    genesisTime: '2020-07-21T16:55:51.591948Z'
  }),
  testnet: Object.freeze({
    network: 'testnet',
    chainId: 'near:testnet',
    displayName: 'NEAR Testnet',
    rpcUrl: NEAR_DEFAULT_RPC.testnet.url,
    explorerUrl: 'https://testnet.nearblocks.io',
    genesisHash: 'FWJ9kR6KFWoyMoNjpLXXGHeuiy7tEY6GmoFeCA5yuc6b',
    genesisHeight: 42_376_888,
    genesisTime: '2020-07-31T03:39:42.911378Z'
  })
} as const satisfies Record<NearNetwork, NearNetworkConfig>)

export function getNearNetworkConfig(network: NearNetwork): NearNetworkConfig {
  return NEAR_NETWORKS[network]
}

export function getNearNetworkConfigs(): readonly NearNetworkConfig[] {
  return Object.freeze([NEAR_NETWORKS.mainnet, NEAR_NETWORKS.testnet])
}

export const NEAR_EXPLORER_ALTERNATIVES: Readonly<
  Record<string, readonly ChainExplorerAlternative[]>
> = {
  'near:mainnet': [
    {
      label: 'Pikespeak',
      baseUrl: 'https://pikespeak.ai',
      transactionPath: 'transaction-viewer',
      addressPath: 'account'
    }
  ]
}

const nearWaitingCapabilities = {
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

const nearAvailableCapabilities = {
  address: {
    status: 'available',
    addressSchemes: ['near'],
    derivationSchemes: ['slip10', 'imported'],
    supportsRotation: false,
    supportsChange: false
  },
  signing: { status: 'available', transactionFormats: ['borsh-v0'], messageFormats: [] },
  transaction: {
    status: 'available',
    model: 'account',
    actions: ['native-transfer', 'token-transfer', 'contract-call']
  }
} satisfies ChainCapabilities

export function nearProductNetwork(config: NearNetworkConfig): ProductChainNetwork {
  return {
    id: config.chainId,
    kind: config.network,
    name: config.network,
    displayName: config.displayName
  }
}

export const nearChain = {
  family: 'near',
  aliases: [],
  featureFlag: NEAR_CHAIN_FEATURE_FLAG,
  defaultEnabled: true,
  icons: {
    near: { file: 'near.svg' }
  },
  availableCapabilities: nearAvailableCapabilities,
  waitingCapabilities: nearWaitingCapabilities,
  initialProductNetworks(network: Network) {
    return [nearProductNetwork(NEAR_NETWORKS[network])]
  },
  bundledAssets(network: Network): readonly BundledAssetDefinition[] {
    const chainId = NEAR_NETWORKS[network].chainId
    return [
      {
        chainId,
        namespace: 'slip44',
        reference: '397',
        kind: 'native',
        metadata: {
          name: 'NEAR',
          symbol: 'NEAR',
          decimals: 24
        },
        source: 'bundled',
        verification: 'trusted'
      },
      ...(network === 'mainnet'
        ? [
            {
              chainId,
              namespace: 'nep141',
              reference: 'wrap.near',
              kind: 'token' as const,
              metadata: {
                name: 'Wrapped NEAR',
                symbol: 'wNEAR',
                decimals: 24
              },
              source: 'bundled' as const,
              verification: 'trusted' as const
            }
          ]
        : [])
    ]
  }
} satisfies ChainConfig
