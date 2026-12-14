import { SOLANA_CHAIN_FEATURE_FLAG } from '@/config/multichain-feature-flags'
import type { ChainModule } from '@/core/chains/module'
import { attestSolanaRpcEndpoint } from './solana-network-attestation'

export const solanaChainModule = {
  family: 'solana',
  featureFlag: SOLANA_CHAIN_FEATURE_FLAG,
  endpoint: {
    attest: attestSolanaRpcEndpoint
  }
} satisfies ChainModule<'solana', Parameters<typeof attestSolanaRpcEndpoint>>
