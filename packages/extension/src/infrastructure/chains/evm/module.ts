import { EVM_CHAIN_FEATURE_FLAG } from '@/config/multichain-feature-flags'
import type { ChainModule } from '@/core/chains/module'
import { attestEvmRpcEndpoint } from './evm-network-attestation'

export const evmChainModule = {
  family: 'evm',
  featureFlag: EVM_CHAIN_FEATURE_FLAG,
  endpoint: {
    attest: attestEvmRpcEndpoint
  }
} satisfies ChainModule<'evm', Parameters<typeof attestEvmRpcEndpoint>>
