import { evmFeatureRuntimePolicy } from '@/background/network/shared/chain-feature-runtime'
import { hasBackgroundEvmTransferCapability } from '@/background/network/evm/evm-transfer'
import { getActiveChainEndpointSettings } from '@/core/chains/chain-endpoint-settings'
import { resolveEvmNetworkCatalog } from '@/core/chains/evm-runtime-config'
import type { RheaSwapTransactionBinding } from '@/core/transactions/domain'
import { createConfiguredEvmRpcClient } from '@/infrastructure/chains/evm'
import { readNymRouting } from '@/infrastructure/chains/nym-private-broadcast-preferences'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import type { RheaSwapEvmTransactionPlan } from '@/services/swap/providers/rhea/model'

function toCall(call: RheaSwapEvmTransactionPlan['transaction'], sender: string) {
  return {
    from: sender,
    to: call.to,
    data: call.data,
    valueRaw: call.value
  }
}

/**
 * Estimates the swap call that follows an ERC-20 approval. When Nym already routes
 * estimates, the extra five-second abort would race the tunnel and fail a valid quote.
 */
export async function estimateSwapGasAfterApproval(
  binding: RheaSwapTransactionBinding,
  plan: RheaSwapEvmTransactionPlan,
  sender: string
): Promise<string | null | undefined> {
  if (
    !plan.approval ||
    !evmFeatureRuntimePolicy.newOperationsEnabled ||
    binding.origin.chainId !== `eip155:${plan.transaction.chainId}` ||
    binding.sourceTarget.toLowerCase() !== plan.transaction.to.toLowerCase()
  ) {
    return undefined
  }
  const network = resolveEvmNetworkCatalog(DEFAULT_NETWORK, getActiveChainEndpointSettings()).find(
    candidate => candidate.chainId === binding.origin.chainId
  )
  if (!network || !hasBackgroundEvmTransferCapability(network)) return undefined
  const rpc = createConfiguredEvmRpcClient(DEFAULT_NETWORK, network)
  const routing = await readNymRouting()
  return rpc.estimateGasAfterCall(
    toCall(plan.approval.transaction, sender),
    toCall(plan.transaction, sender),
    routing.enabled && routing.groups.estimate ? undefined : AbortSignal.timeout(5_000)
  )
}
