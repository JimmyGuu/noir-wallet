import { getActiveChainEndpointSettings } from '@/core/chains/chain-endpoint-settings'
import { resolveEvmNetworkCatalog } from '@/core/chains/evm-runtime-config'
import { resolveEvmFeatureRuntimePolicy } from '@/core/chains/feature-runtime-policy'
import { parseChainId } from '@/core/chains/registry'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import { createConfiguredEvmRpcClient } from '../evm-configured-rpc-client'
import { estimateEvmFirstConfirmation } from './evm-confirmation-estimate'
import { hasBackgroundEvmTransferCapability } from './evm-transfer'

export function createEvmConfirmationEstimateHandlers() {
  const evmFeatureRuntimePolicy = resolveEvmFeatureRuntimePolicy(__ENABLED_CHAIN_FEATURE_FLAGS__)
  return {
    'network/transfer|confirmation|evm'(
      message: unknown,
      _sender?: unknown,
      sendResponse?: (response?: unknown) => void
    ) {
      const request = message as {
        readonly chainId: unknown
        readonly maxFeePerGasWei?: unknown
        readonly maxPriorityFeePerGasWei?: unknown
      }
      const reply = sendResponse as (response?: unknown) => void
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 2_500)
      void (async () => {
        if (!evmFeatureRuntimePolicy.newOperationsEnabled) return null
        const chainId = parseChainId(request.chainId as string)
        if (chainId.namespace !== 'eip155') return null
        const network = resolveEvmNetworkCatalog(
          DEFAULT_NETWORK,
          getActiveChainEndpointSettings()
        ).find(candidate => candidate.chainId === chainId.id)
        if (!network || !hasBackgroundEvmTransferCapability(network)) return null
        const rpc = createConfiguredEvmRpcClient(DEFAULT_NETWORK, network)
        return estimateEvmFirstConfirmation(
          rpc,
          {
            chainId: chainId.id,
            maxFeePerGasWei: request.maxFeePerGasWei as string,
            maxPriorityFeePerGasWei: request.maxPriorityFeePerGasWei as string
          },
          controller.signal
        )
      })()
        .then(result => reply(result))
        .catch(() => reply(null))
        .finally(() => clearTimeout(timeout))
      return true
    }
  }
}
