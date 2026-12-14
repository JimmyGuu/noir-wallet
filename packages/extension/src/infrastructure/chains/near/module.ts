import { NEAR_CHAIN_FEATURE_FLAG } from '@/config/multichain-feature-flags'
import type { ChainModule } from '@/core/chains/module'
import { attestNearRpcEndpoint } from './near-network-attestation'

export const nearChainModule = {
  family: 'near',
  featureFlag: NEAR_CHAIN_FEATURE_FLAG,
  endpoint: {
    attest: attestNearRpcEndpoint
  }
} satisfies ChainModule<'near', Parameters<typeof attestNearRpcEndpoint>>
