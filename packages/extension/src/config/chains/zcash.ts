import type { ChainCapabilities } from '../../core/chains/registry/capabilities'
import { ZCASH_CHAIN_IDS } from '../../core/chains/registry/chain-ids'
import type {
  BundledAssetDefinition,
  ChainConfig,
  ProductChainNetwork,
  WalletNetwork as Network
} from './types'

export const ZCASH_CHAIN_FEATURE_FLAG = 'chain.zcash' as const

export const ZCASH_DEFAULT_RPC = {
  mainnet: {
    id: 'zec-rocks',
    label: 'zec.rocks',
    url: 'https://zjs.zec.rocks'
  },
  testnet: {
    id: 'deltarpc',
    label: 'DeltaRPC',
    url: 'https://zcash-wallet-grpc-testnet.deltarpc.com'
  }
} as const

export const ZCASH_RPC_ENDPOINT_GROUP = {
  chain: 'zcash' as const,
  label: 'Zcash',
  iconChain: 'zec'
}

export const ZCASH_ADDITIONAL_MAINNET_RPC_ENDPOINTS = [
  {
    id: 'deltarpc-web',
    label: 'DeltaRPC Singapore Proxy',
    url: 'https://zcashwebrpc.deltarpc.com'
  }
] as const

export interface NetworkConfig {
  id: Network
  name: string
  chainId: number
  rpcUrl: string
  /** Self-hosted zcashd-style JSON-RPC node (address index + tx queries); empty = unavailable */
  nodeRpcUrl: string
  compactBlockCdn: { baseUrl: string } | null
  explorerUrl: string
  description: string
}

export function getZcashTestnetExplorerUrl(rpcUrl: string): string {
  const origin = new URL(rpcUrl).origin
  if (origin === ZCASH_DEFAULT_RPC.testnet.url || origin === 'https://nu8.valargroup.dev') {
    return 'https://bonsai-testnet.zecblock.com'
  }
  return 'https://testnet.zecblock.com'
}

export const NETWORKS: Record<Network, NetworkConfig> = {
  mainnet: {
    id: 'mainnet',
    name: 'Zcash Mainnet',
    chainId: 1,
    rpcUrl: ZCASH_DEFAULT_RPC.mainnet.url,
    nodeRpcUrl: 'https://zcash-wallet-history.deltarpc.com',
    compactBlockCdn: { baseUrl: 'https://zcashblocks.deltarpc.com/compact-blocks/v3' },
    explorerUrl: 'https://blockchair.com/zcash',
    description: 'Production network for real transactions'
  },
  testnet: {
    id: 'testnet',
    name: 'Zcash Testnet',
    chainId: 2,
    rpcUrl: ZCASH_DEFAULT_RPC.testnet.url,
    nodeRpcUrl: '',
    compactBlockCdn: null,
    explorerUrl: getZcashTestnetExplorerUrl(ZCASH_DEFAULT_RPC.testnet.url),
    description: 'Test network for development'
  }
}

export const ZCASH_DEFAULT_BLOCK_EXPLORER_ID = 'blockchair' as const

export const ZCASH_BLOCK_EXPLORER_OPTIONS = [
  {
    id: 'blockchair' as const,
    label: 'Blockchair',
    baseUrl: 'https://blockchair.com/zcash',
    transactionPath: 'transaction'
  },
  {
    id: 'zcashexplorer' as const,
    label: 'Zcash Explorer',
    baseUrl: 'https://mainnet.zcashexplorer.app',
    transactionPath: 'transactions'
  }
]

const zcashAvailableCapabilities = {
  address: {
    status: 'available',
    addressSchemes: ['zcash-full-unified', 'zcash-shielded-unified', 'zcash-transparent-p2pkh'],
    derivationSchemes: ['zip32-unified'],
    supportsRotation: true,
    supportsChange: false
  },
  signing: {
    status: 'available',
    transactionFormats: ['v5'],
    messageFormats: []
  },
  transaction: {
    status: 'available',
    model: 'hybrid-utxo',
    actions: ['native-transfer', 'shield']
  }
} satisfies ChainCapabilities

const ZCASH_PRODUCT_DISPLAY_NAME = {
  mainnet: 'Zcash',
  testnet: 'Zcash Testnet'
} as const satisfies Record<Network, string>

function zcashProductNetwork(network: Network): ProductChainNetwork {
  return {
    id: ZCASH_CHAIN_IDS[network],
    kind: network,
    name: network,
    displayName: ZCASH_PRODUCT_DISPLAY_NAME[network]
  }
}

export const zcashChain = {
  family: 'zcash',
  aliases: [],
  featureFlag: ZCASH_CHAIN_FEATURE_FLAG,
  defaultEnabled: true,
  icons: {
    zcash: { file: 'zcash.svg' },
    zec: { file: 'zcash.svg' }
  },
  availableCapabilities: zcashAvailableCapabilities,
  initialProductNetworks(network: Network) {
    return [zcashProductNetwork(network)]
  },
  bundledAssets(network: Network): readonly BundledAssetDefinition[] {
    return [
      {
        chainId: ZCASH_CHAIN_IDS[network],
        namespace: 'slip44',
        reference: '133',
        kind: 'native',
        metadata: {
          name: 'Zcash',
          symbol: 'ZEC',
          decimals: 8
        },
        source: 'bundled',
        verification: 'trusted'
      }
    ]
  }
} satisfies ChainConfig
