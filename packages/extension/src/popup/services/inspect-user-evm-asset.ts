import { getActiveChainEndpointSettings } from '@/core/chains/chain-endpoint-settings'
import { resolveEvmNetworkCatalog } from '@/core/chains/evm-runtime-config'
import {
  createAssetRegistry,
  createInitialProductChainRegistry,
  getBundledInitialProductAssetDefinitions
} from '@/core/chains/registry'
import {
  createUserEvmAssetCandidate,
  normalizeUserEvmAssetIdentity,
  type UserEvmAssetCandidate
} from '@/core/chains/user-assets'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import { readErc20Metadata } from '@/infrastructure/chains/evm/evm-erc20-metadata-reader'
import { createConfiguredEvmRpcClient } from '@/infrastructure/chains/evm'
import { lookupTokenContractIcon } from '@/services/clients/coingecko/token-contract-icon'

export async function inspectUserEvmAsset(input: {
  readonly chainId: string
  readonly contractAddress: string
}): Promise<UserEvmAssetCandidate> {
  const networks = resolveEvmNetworkCatalog(DEFAULT_NETWORK, getActiveChainEndpointSettings())
  const customEvmNetworks = networks.filter(network => network.source === 'custom')
  const chains = createInitialProductChainRegistry(DEFAULT_NETWORK, customEvmNetworks)
  const bundledAssets = createAssetRegistry(
    chains,
    getBundledInitialProductAssetDefinitions(DEFAULT_NETWORK, customEvmNetworks)
  )
  const identity = normalizeUserEvmAssetIdentity(chains, input)
  if (bundledAssets.inspect(identity.assetId)) {
    throw new Error('This Token is already built into the wallet')
  }
  const network = networks.find(item => item.chainId === identity.chainId)
  if (!network) throw new Error('The selected EVM network is unavailable')
  const metadata = await readErc20Metadata(
    createConfiguredEvmRpcClient(DEFAULT_NETWORK, network, { direct: true }),
    identity.contractAddress
  )
  const iconUrl = await lookupTokenContractIcon(
    `${identity.chainId}/erc20:${identity.contractAddress}`,
    () => true
  ).catch(() => null)
  return createUserEvmAssetCandidate(chains, {
    ...identity,
    metadata: { ...metadata, ...(iconUrl ? { iconUrl } : {}) },
    inspectedAt: Date.now()
  })
}
