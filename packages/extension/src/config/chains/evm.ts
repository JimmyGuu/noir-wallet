import type { ChainCapabilities } from '../../core/chains/registry/capabilities'
import type {
  BundledAssetDefinition,
  ChainConfig,
  ChainExplorerAlternative,
  ProductChainNetwork,
  WalletNetwork as Network
} from './types'

export const EVM_CHAIN_FEATURE_FLAG = 'chain.evm' as const

export const EVM_DEFAULT_RPC = {
  mainnet: {
    'eip155:1': {
      id: 'publicnode',
      label: 'PublicNode',
      url: 'https://ethereum-rpc.publicnode.com'
    },
    'eip155:56': {
      id: 'official',
      label: 'BNB Chain',
      url: 'https://bsc-dataseed.bnbchain.org'
    },
    'eip155:42161': { id: 'drpc', label: 'dRPC', url: 'https://arbitrum.drpc.org' },
    'eip155:8453': { id: 'official', label: 'Base', url: 'https://mainnet.base.org' },
    'eip155:137': { id: 'drpc', label: 'dRPC', url: 'https://polygon.drpc.org' }
  },
  testnet: {
    'eip155:11155111': {
      id: 'publicnode',
      label: 'PublicNode',
      url: 'https://ethereum-sepolia-rpc.publicnode.com'
    },
    'eip155:97': {
      id: 'official',
      label: 'BNB Chain',
      url: 'https://bsc-testnet-dataseed.bnbchain.org'
    },
    'eip155:421614': {
      id: 'official',
      label: 'Arbitrum',
      url: 'https://sepolia-rollup.arbitrum.io/rpc'
    },
    'eip155:84532': { id: 'official', label: 'Base', url: 'https://sepolia.base.org' },
    'eip155:80002': { id: 'drpc', label: 'dRPC', url: 'https://polygon-amoy.drpc.org' }
  }
} as const

export function getDefaultEvmRpcEndpoint(network: Network, chainId: string) {
  const endpoints: Readonly<
    Record<
      string,
      { readonly id: string; readonly label: string; readonly url: string } | undefined
    >
  > = EVM_DEFAULT_RPC[network]
  const endpoint = endpoints[chainId]
  if (!endpoint) throw new Error(`No EVM RPC endpoint configured for ${chainId}`)
  return endpoint
}

export const EVM_EXPLORER_ALTERNATIVES: Readonly<
  Record<string, readonly ChainExplorerAlternative[]>
> = {
  'eip155:1': [
    { label: 'Blockscout', baseUrl: 'https://eth.blockscout.com', transactionPath: 'tx' }
  ],
  'eip155:42161': [
    { label: 'Blockscout', baseUrl: 'https://arbitrum.blockscout.com', transactionPath: 'tx' }
  ],
  'eip155:8453': [
    { label: 'Blockscout', baseUrl: 'https://base.blockscout.com', transactionPath: 'tx' }
  ],
  'eip155:10': [
    { label: 'Blockscout', baseUrl: 'https://optimism.blockscout.com', transactionPath: 'tx' }
  ],
  'eip155:137': [
    { label: 'Blockscout', baseUrl: 'https://polygon.blockscout.com', transactionPath: 'tx' }
  ],
  'eip155:100': [
    { label: 'Blockscout', baseUrl: 'https://gnosis.blockscout.com', transactionPath: 'tx' }
  ],
  'eip155:11155111': [
    { label: 'Blockscout', baseUrl: 'https://eth-sepolia.blockscout.com', transactionPath: 'tx' }
  ],
  'eip155:421614': [
    {
      label: 'Blockscout',
      baseUrl: 'https://arbitrum-sepolia.blockscout.com',
      transactionPath: 'tx'
    }
  ],
  'eip155:84532': [
    { label: 'Blockscout', baseUrl: 'https://base-sepolia.blockscout.com', transactionPath: 'tx' }
  ],
  'eip155:11155420': [
    {
      label: 'Blockscout',
      baseUrl: 'https://optimism-sepolia.blockscout.com',
      transactionPath: 'tx'
    }
  ]
}

export interface EvmNetworkConfig {
  readonly networkMode: Network
  readonly chainId: `eip155:${string}`
  readonly numericChainId: number
  readonly networkName: string
  readonly displayName: string
  readonly iconChain: string
  readonly nativeCurrency: Readonly<{
    readonly name: string
    readonly symbol: string
    readonly decimals: number
    readonly slip44Reference: string
  }>
  readonly rpcUrl: string
  readonly historyApiUrl?: string
  readonly explorerUrl: string
  readonly usdcContract?: `0x${string}`
  readonly bundledErc20Assets?: readonly {
    readonly contract: `0x${string}`
    readonly name: string
    readonly symbol: string
    readonly decimals: number
  }[]
}

interface DefaultEvmNetworkConfig extends EvmNetworkConfig {
  readonly usdcContract: `0x${string}`
}

function defineNetwork<const T extends Omit<EvmNetworkConfig, 'rpcUrl'>>(
  config: T
): Readonly<T & { rpcUrl: string }> {
  return Object.freeze({
    ...config,
    nativeCurrency: Object.freeze({ ...config.nativeCurrency }),
    rpcUrl: getDefaultEvmRpcEndpoint(config.networkMode, config.chainId).url
  })
}

export const BUILTIN_EVM_NETWORKS = Object.freeze({
  mainnet: Object.freeze([
    defineNetwork({
      networkMode: 'mainnet',
      chainId: 'eip155:1',
      numericChainId: 1,
      networkName: 'mainnet',
      displayName: 'Ethereum',
      iconChain: 'eth',
      nativeCurrency: {
        name: 'Ether',
        symbol: 'ETH',
        decimals: 18,
        slip44Reference: '60'
      },
      explorerUrl: 'https://etherscan.io',
      usdcContract: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
      bundledErc20Assets: [
        {
          contract: '0xdac17f958d2ee523a2206206994597c13d831ec7',
          name: 'Tether USD',
          symbol: 'USDT',
          decimals: 6
        }
      ]
    }),
    defineNetwork({
      networkMode: 'mainnet',
      chainId: 'eip155:42161',
      numericChainId: 42_161,
      networkName: 'arbitrum-one',
      displayName: 'Arbitrum',
      iconChain: 'arbitrum',
      nativeCurrency: {
        name: 'Ether',
        symbol: 'ETH',
        decimals: 18,
        slip44Reference: '60'
      },
      explorerUrl: 'https://arbiscan.io',
      usdcContract: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831'
    }),
    defineNetwork({
      networkMode: 'mainnet',
      chainId: 'eip155:56',
      numericChainId: 56,
      networkName: 'bsc-mainnet',
      displayName: 'BNB Chain',
      iconChain: 'bsc',
      nativeCurrency: {
        name: 'BNB',
        symbol: 'BNB',
        decimals: 18,
        slip44Reference: '714'
      },
      explorerUrl: 'https://bscscan.com',
      bundledErc20Assets: [
        {
          contract: '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d',
          name: 'USD Coin',
          symbol: 'USDC',
          decimals: 18
        },
        {
          contract: '0x55d398326f99059ff775485246999027b3197955',
          name: 'Tether USD',
          symbol: 'USDT',
          decimals: 18
        }
      ]
    }),
    defineNetwork({
      networkMode: 'mainnet',
      chainId: 'eip155:8453',
      numericChainId: 8_453,
      networkName: 'base-mainnet',
      displayName: 'Base',
      iconChain: 'base',
      nativeCurrency: {
        name: 'Ether',
        symbol: 'ETH',
        decimals: 18,
        slip44Reference: '60'
      },
      explorerUrl: 'https://basescan.org',
      usdcContract: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'
    }),
    defineNetwork({
      networkMode: 'mainnet',
      chainId: 'eip155:137',
      numericChainId: 137,
      networkName: 'polygon-mainnet',
      displayName: 'Polygon',
      iconChain: 'polygon',
      nativeCurrency: {
        name: 'POL',
        symbol: 'POL',
        decimals: 18,
        slip44Reference: '966'
      },
      explorerUrl: 'https://polygonscan.com',
      usdcContract: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
      bundledErc20Assets: [
        {
          contract: '0x7ceb23fd6bc0add59e62ac25578270cff1b9f619',
          name: 'Wrapped Ether',
          symbol: 'WETH',
          decimals: 18
        }
      ]
    })
  ] as const),
  testnet: Object.freeze([
    defineNetwork({
      networkMode: 'testnet',
      chainId: 'eip155:11155111',
      numericChainId: 11_155_111,
      networkName: 'sepolia',
      displayName: 'Ethereum Sepolia',
      iconChain: 'eth',
      nativeCurrency: {
        name: 'Sepolia Ether',
        symbol: 'ETH',
        decimals: 18,
        slip44Reference: '60'
      },
      explorerUrl: 'https://sepolia.etherscan.io',
      usdcContract: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238'
    }),
    defineNetwork({
      networkMode: 'testnet',
      chainId: 'eip155:421614',
      numericChainId: 421_614,
      networkName: 'arbitrum-sepolia',
      displayName: 'Arbitrum Sepolia',
      iconChain: 'arbitrum',
      nativeCurrency: {
        name: 'Sepolia Ether',
        symbol: 'ETH',
        decimals: 18,
        slip44Reference: '60'
      },
      historyApiUrl: 'https://arbitrum-sepolia.blockscout.com/api/',
      explorerUrl: 'https://sepolia.arbiscan.io',
      usdcContract: '0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d'
    }),
    defineNetwork({
      networkMode: 'testnet',
      chainId: 'eip155:97',
      numericChainId: 97,
      networkName: 'bsc-testnet',
      displayName: 'BSC Testnet',
      iconChain: 'bsc',
      nativeCurrency: {
        name: 'Testnet BNB',
        symbol: 'tBNB',
        decimals: 18,
        slip44Reference: '714'
      },
      explorerUrl: 'https://testnet.bscscan.com'
    }),
    defineNetwork({
      networkMode: 'testnet',
      chainId: 'eip155:84532',
      numericChainId: 84_532,
      networkName: 'base-sepolia',
      displayName: 'Base Sepolia',
      iconChain: 'base',
      nativeCurrency: {
        name: 'Sepolia Ether',
        symbol: 'ETH',
        decimals: 18,
        slip44Reference: '60'
      },
      explorerUrl: 'https://sepolia.basescan.org',
      usdcContract: '0x036CbD53842c5426634e7929541eC2318f3dCF7e'
    }),
    defineNetwork({
      networkMode: 'testnet',
      chainId: 'eip155:80002',
      numericChainId: 80_002,
      networkName: 'polygon-amoy',
      displayName: 'Polygon Amoy',
      iconChain: 'polygon',
      nativeCurrency: {
        name: 'POL',
        symbol: 'POL',
        decimals: 18,
        slip44Reference: '966'
      },
      explorerUrl: 'https://amoy.polygonscan.com',
      usdcContract: '0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582'
    })
  ] as const)
} as const satisfies Record<Network, readonly EvmNetworkConfig[]>)

export function getRetiredEvmNetworkIdentities(network: Network) {
  return RETIRED_EVM_NETWORK_IDENTITIES[network]
}

export type EvmNetworkIdentity = Pick<
  EvmNetworkConfig,
  'chainId' | 'displayName' | 'networkName' | 'iconChain'
>

const RETIRED_EVM_NETWORK_IDENTITIES = {
  mainnet: [
    {
      chainId: 'eip155:10',
      displayName: 'Optimism',
      networkName: 'op-mainnet',
      iconChain: 'optimism',
      slip44Reference: '60'
    },
    {
      chainId: 'eip155:43114',
      displayName: 'Avalanche',
      networkName: 'avalanche-c-chain',
      iconChain: 'avax',
      slip44Reference: '9000'
    },
    {
      chainId: 'eip155:143',
      displayName: 'Monad',
      networkName: 'monad-mainnet',
      iconChain: 'monad',
      slip44Reference: '268435779'
    },
    {
      chainId: 'eip155:100',
      displayName: 'Gnosis',
      networkName: 'gnosis-mainnet',
      iconChain: 'gnosis',
      slip44Reference: '700'
    },
    {
      chainId: 'eip155:9745',
      displayName: 'Plasma',
      networkName: 'plasma-mainnet',
      iconChain: 'plasma',
      slip44Reference: '60'
    },
    {
      chainId: 'eip155:196',
      displayName: 'X Layer',
      networkName: 'xlayer-mainnet',
      iconChain: 'xlayer',
      slip44Reference: '60'
    },
    {
      chainId: 'eip155:80094',
      displayName: 'Berachain',
      networkName: 'berachain-mainnet',
      iconChain: 'bera',
      slip44Reference: '8008'
    }
  ],
  testnet: [
    {
      chainId: 'eip155:11155420',
      displayName: 'OP Sepolia',
      networkName: 'op-sepolia',
      iconChain: 'optimism',
      slip44Reference: '60'
    },
    {
      chainId: 'eip155:43113',
      displayName: 'Avalanche Fuji',
      networkName: 'avalanche-fuji',
      iconChain: 'avax',
      slip44Reference: '9000'
    }
  ]
} as const

const KNOWN_EVM_NETWORK_IDENTITIES: Readonly<Record<Network, readonly EvmNetworkIdentity[]>> = {
  mainnet: Object.freeze([
    ...BUILTIN_EVM_NETWORKS.mainnet,
    ...RETIRED_EVM_NETWORK_IDENTITIES.mainnet
  ]),
  testnet: Object.freeze([
    ...BUILTIN_EVM_NETWORKS.testnet,
    ...RETIRED_EVM_NETWORK_IDENTITIES.testnet
  ])
}

export function getKnownEvmNetworkIdentities(network: Network): readonly EvmNetworkIdentity[] {
  return KNOWN_EVM_NETWORK_IDENTITIES[network]
}

const EVM_ANKR_HISTORY_BLOCKCHAINS: Readonly<Record<string, string>> = Object.freeze({
  'eip155:1': 'eth',
  'eip155:10': 'optimism',
  'eip155:56': 'bsc',
  'eip155:100': 'gnosis',
  'eip155:137': 'polygon',
  'eip155:196': 'xlayer',
  'eip155:8453': 'base',
  'eip155:42161': 'arbitrum',
  'eip155:43114': 'avalanche',
  'eip155:11155111': 'eth_sepolia',
  'eip155:84532': 'base_sepolia',
  'eip155:11155420': 'optimism_sepolia',
  'eip155:80002': 'polygon_amoy',
  'eip155:43113': 'avalanche_fuji'
})

export function getEvmAnkrHistoryBlockchain(chainId: string): string | undefined {
  return EVM_ANKR_HISTORY_BLOCKCHAINS[chainId]
}

export const EVM_NETWORKS = Object.freeze({
  mainnet: BUILTIN_EVM_NETWORKS.mainnet[0],
  testnet: BUILTIN_EVM_NETWORKS.testnet[0]
} as const satisfies Record<Network, DefaultEvmNetworkConfig>)

export function getEvmNetworkConfigs(network: Network): readonly EvmNetworkConfig[] {
  return BUILTIN_EVM_NETWORKS[network]
}

export function findBuiltinEvmNetworkConfig(
  network: Network,
  chainId: string
): EvmNetworkConfig | undefined {
  return BUILTIN_EVM_NETWORKS[network].find(config => config.chainId === chainId)
}

export function getEvmNetworkConfig(network: Network): DefaultEvmNetworkConfig {
  return EVM_NETWORKS[network]
}

export function getEvmAssetDefinitions(
  config: EvmNetworkConfig
): readonly BundledAssetDefinition[] {
  return Object.freeze([
    Object.freeze({
      chainId: config.chainId,
      namespace: 'slip44',
      reference: config.nativeCurrency.slip44Reference,
      kind: 'native',
      metadata: {
        name: config.nativeCurrency.name,
        symbol: config.nativeCurrency.symbol,
        decimals: config.nativeCurrency.decimals
      },
      source: 'bundled',
      verification: 'trusted'
    }),
    ...(config.usdcContract
      ? [
          Object.freeze({
            chainId: config.chainId,
            namespace: 'erc20',
            reference: config.usdcContract,
            kind: 'token' as const,
            metadata: { name: 'USD Coin', symbol: 'USDC', decimals: 6 },
            source: 'bundled' as const,
            verification: 'trusted' as const
          })
        ]
      : []),
    ...(config.bundledErc20Assets ?? []).map(({ contract, ...metadata }) =>
      Object.freeze({
        chainId: config.chainId,
        namespace: 'erc20',
        reference: contract,
        kind: 'token' as const,
        metadata,
        source: 'bundled' as const,
        verification: 'trusted' as const
      })
    )
  ])
}

const evmAvailableCapabilities = {
  address: {
    status: 'available',
    addressSchemes: ['evm'],
    derivationSchemes: ['bip44', 'imported'],
    supportsRotation: false,
    supportsChange: false
  },
  signing: {
    status: 'available',
    transactionFormats: ['legacy', 'eip2930', 'eip1559'],
    messageFormats: ['eip191', 'eip712']
  },
  transaction: {
    status: 'available',
    model: 'account',
    actions: ['native-transfer', 'token-transfer']
  }
} satisfies ChainCapabilities

export function evmProductNetwork(config: EvmNetworkConfig): ProductChainNetwork {
  return {
    id: config.chainId,
    kind: config.networkMode,
    name: config.networkName,
    displayName: config.displayName
  }
}

export const evmChain = {
  family: 'evm',
  aliases: ['eip155'],
  featureFlag: EVM_CHAIN_FEATURE_FLAG,
  defaultEnabled: true,
  icons: {
    arb: { file: 'arbitrum.svg' },
    arbitrum: { file: 'arbitrum.svg' },
    avalanche: { file: 'avalanche.svg' },
    avax: { file: 'avalanche.svg' },
    base: { file: 'base.svg' },
    bera: { file: 'berachain.svg' },
    berachain: { file: 'berachain.svg' },
    bsc: { file: 'bsc.svg' },
    eth: { file: 'ethereum.svg' },
    ethereum: { file: 'ethereum.svg' },
    evm: { file: 'evm.svg' },
    gnosis: { file: 'gnosis.svg' },
    monad: { file: 'monad.svg' },
    op: { file: 'optimism.svg' },
    optimism: { file: 'optimism.svg' },
    plasma: { file: 'plasma.svg' },
    pol: { file: 'polygon.svg' },
    polygon: { file: 'polygon.svg' },
    xlayer: { file: 'xlayer.svg' }
  },
  availableCapabilities: evmAvailableCapabilities,
  initialProductNetworks(network: Network) {
    return getEvmNetworkConfigs(network).map(evmProductNetwork)
  },
  bundledAssets(network: Network): readonly BundledAssetDefinition[] {
    return getEvmNetworkConfigs(network).flatMap(config => [...getEvmAssetDefinitions(config)])
  }
} satisfies ChainConfig
