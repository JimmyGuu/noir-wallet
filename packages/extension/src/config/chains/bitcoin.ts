import { BITCOIN_ADDRESS_POLICY } from '../../core/chains/bitcoin/address-policy'
import type { ChainCapabilities } from '../../core/chains/registry/capabilities'
import { BITCOIN_CHAIN_IDS } from '../../core/chains/registry/chain-ids'
import type {
  BundledAssetDefinition,
  ChainConfig,
  ChainExplorerAlternative,
  ProductChainNetwork,
  WalletNetwork as Network
} from './types'

export const BITCOIN_CHAIN_FEATURE_FLAG = 'chain.bitcoin' as const

export const BITCOIN_DEFAULT_RPC = {
  mainnet: { id: 'mempool-space', label: 'mempool.space', url: 'https://mempool.space/api/' },
  testnet: {
    id: 'mempool-space',
    label: 'mempool.space',
    url: 'https://mempool.space/testnet/api/'
  }
} as const

export interface BitcoinNetworkConfig {
  readonly networkMode: Network
  readonly chainId: string
  readonly networkName: 'mainnet' | 'testnet3'
  readonly displayName: string
  readonly explorerUrl: string
  readonly requiredConfirmations: number
}

export const BITCOIN_NETWORKS: Readonly<Record<Network, BitcoinNetworkConfig>> = Object.freeze({
  mainnet: Object.freeze({
    networkMode: 'mainnet',
    chainId: BITCOIN_CHAIN_IDS.mainnet,
    networkName: 'mainnet',
    displayName: 'Bitcoin',
    explorerUrl: 'https://mempool.space',
    requiredConfirmations: 6
  }),
  testnet: Object.freeze({
    networkMode: 'testnet',
    chainId: BITCOIN_CHAIN_IDS.testnet,
    networkName: 'testnet3',
    displayName: 'Bitcoin Testnet',
    explorerUrl: 'https://mempool.space/testnet',
    requiredConfirmations: 6
  })
} as const satisfies Record<Network, BitcoinNetworkConfig>)

export function getBitcoinNetworkConfig(network: Network): BitcoinNetworkConfig {
  return BITCOIN_NETWORKS[network]
}

export const BITCOIN_EXPLORER_ALTERNATIVES: Readonly<
  Record<string, readonly ChainExplorerAlternative[]>
> = {
  [BITCOIN_CHAIN_IDS.mainnet]: [
    { label: 'Blockstream', baseUrl: 'https://blockstream.info', transactionPath: 'tx' }
  ],
  [BITCOIN_CHAIN_IDS.testnet]: [
    { label: 'Blockstream', baseUrl: 'https://blockstream.info/testnet', transactionPath: 'tx' }
  ]
}

const bitcoinAddressTargets = BITCOIN_ADDRESS_POLICY.importDiscovery

const bitcoinAvailableCapabilities = {
  address: {
    status: 'available',
    addressSchemes: bitcoinAddressTargets.map(target => target.addressScheme),
    derivationSchemes: [
      ...bitcoinAddressTargets.map(target => target.derivationScheme),
      'imported'
    ],
    supportsRotation: true,
    supportsChange: true
  },
  signing: {
    status: 'available',
    transactionFormats: ['psbt-v0'],
    messageFormats: ['bip322']
  },
  transaction: {
    status: 'available',
    model: 'utxo',
    actions: ['native-transfer']
  }
} satisfies ChainCapabilities

function bitcoinProductNetwork(network: Network): ProductChainNetwork {
  const config = BITCOIN_NETWORKS[network]
  return {
    id: config.chainId,
    kind: network,
    name: network,
    displayName: config.displayName
  }
}

export const bitcoinChain = {
  family: 'bitcoin',
  aliases: ['bip122'],
  featureFlag: BITCOIN_CHAIN_FEATURE_FLAG,
  defaultEnabled: false,
  icons: {
    bitcoin: { file: 'bitcoin.svg' },
    btc: { file: 'bitcoin.svg' }
  },
  availableCapabilities: bitcoinAvailableCapabilities,
  initialProductNetworks(network: Network) {
    return [bitcoinProductNetwork(network)]
  },
  bundledAssets(network: Network): readonly BundledAssetDefinition[] {
    return [
      {
        chainId: BITCOIN_CHAIN_IDS[network],
        namespace: 'slip44',
        reference: '0',
        kind: 'native',
        metadata: {
          name: 'Bitcoin',
          symbol: 'BTC',
          decimals: 8
        },
        source: 'bundled',
        verification: 'trusted'
      }
    ]
  }
} satisfies ChainConfig
