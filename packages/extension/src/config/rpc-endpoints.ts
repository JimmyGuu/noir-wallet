import { BITCOIN_DEFAULT_RPC } from './chains/bitcoin'
import { EVM_DEFAULT_RPC, getDefaultEvmRpcEndpoint } from './chains/evm'
import { NEAR_DEFAULT_RPC } from './chains/near'
import { SOLANA_DEFAULT_RPC } from './chains/solana'
import {
  ZCASH_ADDITIONAL_MAINNET_RPC_ENDPOINTS,
  ZCASH_DEFAULT_RPC,
  ZCASH_RPC_ENDPOINT_GROUP
} from './chains/zcash'

export type RpcEndpointChain = 'zcash'
export type RpcEndpointId = string

export interface RpcEndpointOption {
  id: RpcEndpointId
  label: string
  url: string
}

export interface RpcEndpointGroup {
  chain: RpcEndpointChain
  label: string
  iconChain: string
  options: RpcEndpointOption[]
}

export const RPC_REGISTRY_URL = 'https://rpc.zknoir.com/v1/rpc-endpoints?scope=multichain'
export const RPC_PROBE_TIMEOUT_MS = 5_000
export const RPC_REGISTRY_FETCH_TIMEOUT_MS = 3_000
export const MAX_GRPC_WEB_RESPONSE_BYTES = 1_048_576

export const RPC_DEFAULT_ENDPOINTS = {
  zcash: ZCASH_DEFAULT_RPC,
  evm: EVM_DEFAULT_RPC,
  bitcoin: BITCOIN_DEFAULT_RPC,
  solana: SOLANA_DEFAULT_RPC,
  near: NEAR_DEFAULT_RPC
} as const

export { getDefaultEvmRpcEndpoint }

export const RPC_ENDPOINT_GROUPS: RpcEndpointGroup[] = [
  {
    chain: ZCASH_RPC_ENDPOINT_GROUP.chain,
    label: ZCASH_RPC_ENDPOINT_GROUP.label,
    iconChain: ZCASH_RPC_ENDPOINT_GROUP.iconChain,
    options: [RPC_DEFAULT_ENDPOINTS.zcash.mainnet, ...ZCASH_ADDITIONAL_MAINNET_RPC_ENDPOINTS]
  }
]
