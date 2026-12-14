import {
  findBuiltinEvmNetworkConfig,
  getEvmNetworkConfig,
  type EvmNetworkConfig
} from '@/config/networks'
import type { RpcEndpointOption } from '@/config/rpc-endpoints'
import {
  findChainEndpointOverride,
  getActiveChainEndpointSettings
} from '@/core/chains/chain-endpoint-settings'
import type { Network } from '@/types'
import { getEvmRpcEndpointOptions } from '../shared/managed-rpc-endpoints'
import { createEvmRpcFailoverClient } from './evm-rpc-failover-client'
import type {
  EvmBalanceRpc,
  EvmBroadcastRpc,
  EvmContractRpc,
  EvmDAppReadRpc,
  EvmNonceQueueEndpointSelector,
  EvmSequentialSimulationRpc,
  EvmTransactionRpc
} from './evm-rpc-client'

/** `direct` keeps every request of the client outside the Nym router. */
export function createConfiguredEvmRpcClient(
  network: Network,
  configuredNetwork: EvmNetworkConfig = getEvmNetworkConfig(network),
  options: { readonly direct?: boolean } = {}
): EvmBalanceRpc &
  EvmContractRpc &
  EvmTransactionRpc &
  EvmBroadcastRpc &
  EvmDAppReadRpc &
  EvmSequentialSimulationRpc &
  EvmNonceQueueEndpointSelector {
  const builtin = findBuiltinEvmNetworkConfig(network, configuredNetwork.chainId)
  const bundled = builtin ? getEvmRpcEndpointOptions(network, configuredNetwork.chainId) : []
  const preferredUrl = new URL(configuredNetwork.rpcUrl).toString()
  const matching = bundled.find(option => new URL(option.url).toString() === preferredUrl)
  const preferred: RpcEndpointOption =
    matching ??
    Object.freeze({ id: 'preferred', label: 'Preferred', url: configuredNetwork.rpcUrl })
  const manuallySelected = findChainEndpointOverride(
    getActiveChainEndpointSettings(),
    configuredNetwork.chainId
  )?.rpc
  const endpoints = manuallySelected
    ? [preferred]
    : builtin
      ? () => getEvmRpcEndpointOptions(network, configuredNetwork.chainId)
      : [preferred]
  return createEvmRpcFailoverClient({
    chainId: configuredNetwork.chainId,
    endpoints,
    ...(options.direct ? { direct: true } : {})
  })
}
