import { ZCASH_CHAIN_FEATURE_FLAG } from '@/config/multichain-feature-flags'
import type { ChainModule } from '@/core/chains/module'
import { attestZcashLightwalletdEndpoint } from './zcash-network-attestation'

export const zcashChainModule = {
  family: 'zcash',
  featureFlag: ZCASH_CHAIN_FEATURE_FLAG,
  endpoint: {
    attest: attestZcashLightwalletdEndpoint
  }
} satisfies ChainModule<'zcash', Parameters<typeof attestZcashLightwalletdEndpoint>>
