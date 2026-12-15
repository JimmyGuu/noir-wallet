import { EVM_CHAIN_FEATURE_FLAG } from '@/config/multichain-feature-flags'
import type { ChainModule } from '@/core/chains/module'
import { Eip1193ProviderError, type Eip1193ErrorCode } from '@/core/dapp/eip1193'
import { EVM_TRANSACTION_MONITOR_ALARM } from '@/core/transactions/monitor-alarms'
import { createEvmDappModuleHandler } from './dapp/evm-dapp-module'
import { createEvmChainMonitor } from './evm-chain-monitor'
import { attestEvmRpcEndpoint } from './evm-network-attestation'
import { createEvmConfirmationEstimateHandlers } from './wallet/evm-confirmation-estimate-messages'
import { createEvmTransferHandlers } from './wallet/evm-transfer-messages'
import { evmTransferRouteSpecs } from './wallet/evm-transfer-routes'
import type { BackgroundEvmTransferRouter } from './wallet/evm-transfer-router'

export const evmChainModule = {
  family: 'evm',
  featureFlag: EVM_CHAIN_FEATURE_FLAG,
  endpoint: {
    attest: attestEvmRpcEndpoint
  },
  monitor: {
    alarm: EVM_TRANSACTION_MONITOR_ALARM,
    create: createEvmChainMonitor
  },
  wallet: {
    routes: evmTransferRouteSpecs.map(route => ({
      action: route.action,
      parsed: route.parsed,
      keepPayloadAction: route.keepPayloadAction,
      ...('restoreActionFrom' in route ? { restoreActionFrom: route.restoreActionFrom } : {})
    })),
    create(ports) {
      const handlers = createEvmTransferHandlers({
        getRouter: () => ports.readEvmTransferRouter() as BackgroundEvmTransferRouter | null,
        readCatalog: () => ports.readEvmTransferCatalog(),
        ports
      })
      const confirmation = createEvmConfirmationEstimateHandlers()
      return {
        'estimate-fee': handlers['network/transfer|estimate-fee|evm'],
        'estimate-contract-fee': handlers['network/transfer|estimate-contract-fee|evm'],
        prepare: handlers['network/transfer|prepare|evm'],
        'prepare-contract': handlers['network/transfer|prepare-contract|evm'],
        allowance: handlers['network/transfer|allowance|evm'],
        cancel: handlers['network/transfer|cancel|evm'],
        'speed-up': handlers['network/transfer|speed-up|evm'],
        'estimate-replacement-fee': handlers['network/transfer|estimate-replacement-fee|evm'],
        'estimate-nonce-fee': handlers['network/transfer|estimate-nonce-fee|evm'],
        nonce: handlers['network/transfer|nonce|evm'],
        'prepare-nonce': handlers['network/transfer|prepare-nonce|evm'],
        pending: handlers['network/transfer|pending|evm'],
        approve: handlers['network/transfer|approve|evm'],
        'keystone-sign': handlers['network/transfer|keystone-sign|evm'],
        'keystone-submit': handlers['network/transfer|keystone-submit|evm'],
        reject: handlers['network/transfer|reject|evm'],
        resume: handlers['network/transfer|resume|evm'],
        confirmation: confirmation['network/transfer|confirmation|evm']
      }
    }
  },
  dapp: {
    namespace: 'evm',
    approvalActions: ['evmConnect', 'evmTransaction', 'evmMessage', 'evmGasFunding'],
    providerError(code: number, message: string) {
      return new Eip1193ProviderError(code as Eip1193ErrorCode, message)
    },
    create: createEvmDappModuleHandler
  }
} satisfies ChainModule<'evm', Parameters<typeof attestEvmRpcEndpoint>>
