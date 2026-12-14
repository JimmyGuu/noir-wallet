import type {
  ChainCapabilities,
  ChainFamily,
  ChainNetworkKind
} from '../../core/chains/registry/capabilities'

export type WalletNetwork = 'mainnet' | 'testnet'

export interface ProductChainNetwork {
  readonly id: string
  readonly kind: ChainNetworkKind
  readonly name: string
  readonly displayName: string
}

export interface ChainIconReference {
  readonly file: string
}

export interface ChainExplorerAlternative {
  readonly label: string
  readonly baseUrl: string
  readonly transactionPath: string
  readonly addressPath?: string
}

export interface BundledAssetDefinition {
  readonly chainId: string
  readonly namespace: string
  readonly reference: string
  readonly kind: 'native' | 'token'
  readonly metadata: {
    readonly name: string
    readonly symbol: string
    readonly decimals: number
    readonly iconUrl?: string
  }
  readonly source: 'bundled'
  readonly verification: 'trusted'
}

export interface ChainConfig {
  readonly family: Exclude<ChainFamily, 'tron'>
  readonly aliases: readonly string[]
  readonly featureFlag: `chain.${string}`
  readonly defaultEnabled: boolean
  readonly icons: Readonly<Record<string, ChainIconReference>>
  readonly availableCapabilities: ChainCapabilities
  readonly waitingCapabilities?: ChainCapabilities
  initialProductNetworks(network: WalletNetwork): readonly ProductChainNetwork[]
  bundledAssets(network: WalletNetwork): readonly BundledAssetDefinition[]
}
