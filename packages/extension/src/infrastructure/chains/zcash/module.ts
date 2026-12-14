import { ZCASH_CHAIN_FEATURE_FLAG } from '@/config/multichain-feature-flags'
import type { ChainModule } from '@/core/chains/module'
import { readZcashPortfolioSource } from './zcash-balance-reader'
import { fetchZcashChainTip } from './zcash-chain-tip'
import { attestZcashLightwalletdEndpoint } from './zcash-network-attestation'
import { probeZeroIndexerEndpoint } from './zero-indexer-probe'

export const zcashChainModule = {
  family: 'zcash',
  featureFlag: ZCASH_CHAIN_FEATURE_FLAG,
  endpoint: {
    attest: attestZcashLightwalletdEndpoint
  },
  portfolio: {
    readSource: readZcashPortfolioSource
  },
  chainTip: {
    read: fetchZcashChainTip
  },
  zeroIndexer: {
    probe: probeZeroIndexerEndpoint
  }
} satisfies ChainModule<
  'zcash',
  Parameters<typeof attestZcashLightwalletdEndpoint>,
  Parameters<typeof readZcashPortfolioSource>[0],
  Parameters<typeof fetchZcashChainTip>,
  Parameters<typeof probeZeroIndexerEndpoint>
>
