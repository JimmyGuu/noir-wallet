import { BITCOIN_CHAIN_FEATURE_FLAG } from '@/config/multichain-feature-flags'
import type { ChainModule } from '@/core/chains/module'
import { BitcoinProviderError } from '@/core/dapp/bitcoin-provider'
import { attestBitcoinEsploraEndpoint } from './bitcoin-network-attestation'
import {
  BITCOIN_TRANSACTION_MONITOR_ALARM,
  createBitcoinChainMonitor
} from './bitcoin-chain-monitor'
import { createBitcoinDappModuleHandler } from './dapp/bitcoin-dapp'
import { createBitcoinTransferHandlers } from './wallet/bitcoin-transfer-messages'
import { bitcoinTransferRouteSpecs } from './wallet/bitcoin-transfer-routes'

export const bitcoinChainModule = {
  family: 'bitcoin',
  featureFlag: BITCOIN_CHAIN_FEATURE_FLAG,
  endpoint: {
    attest: attestBitcoinEsploraEndpoint
  },
  monitor: {
    alarm: BITCOIN_TRANSACTION_MONITOR_ALARM,
    create: createBitcoinChainMonitor
  },
  wallet: {
    routes: bitcoinTransferRouteSpecs.map(route => ({
      action: route.action,
      parsed: route.parsed,
      keepPayloadAction: route.keepPayloadAction
    })),
    create(ports) {
      const handlers = createBitcoinTransferHandlers(
        () => ports.readBitcoinTransferController(),
        ports
      )
      return {
        prepare: handlers['network/transfer|prepare|bitcoin'],
        pending: handlers['network/transfer|pending|bitcoin'],
        approve: handlers['network/transfer|approve|bitcoin'],
        'keystone-sign': handlers['network/transfer|keystone-sign|bitcoin'],
        'keystone-submit': handlers['network/transfer|keystone-submit|bitcoin'],
        reject: handlers['network/transfer|reject|bitcoin'],
        resume: handlers['network/transfer|resume|bitcoin']
      }
    }
  },
  dapp: {
    namespace: 'bitcoin',
    approvalActions: ['bitcoinConnect', 'bitcoinTransaction', 'bitcoinMessage'],
    providerError(code: number, message: string) {
      return new BitcoinProviderError(code as BitcoinProviderError['code'], message)
    },
    create: createBitcoinDappModuleHandler
  }
} satisfies ChainModule<'bitcoin', Parameters<typeof attestBitcoinEsploraEndpoint>>
