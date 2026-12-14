import { BITCOIN_CHAIN_FEATURE_FLAG } from '@/config/multichain-feature-flags'
import type { ChainModule } from '@/core/chains/module'
import { attestBitcoinEsploraEndpoint } from './bitcoin-network-attestation'

export const bitcoinChainModule = {
  family: 'bitcoin',
  featureFlag: BITCOIN_CHAIN_FEATURE_FLAG,
  endpoint: {
    attest: attestBitcoinEsploraEndpoint
  }
} satisfies ChainModule<'bitcoin', Parameters<typeof attestBitcoinEsploraEndpoint>>
