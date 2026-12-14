import { NEAR_CHAIN_FEATURE_FLAG } from '@/config/multichain-feature-flags'
import type { ChainModule } from '@/core/chains/module'
import {
  NativeTransferProviderError,
  type NativeTransferProviderErrorCode
} from '@/core/dapp/native-transfer-provider'
import { NEAR_TRANSACTION_MONITOR_ALARM } from '@/core/transactions/monitor-alarms'
import { createNearDappModuleHandler } from './dapp/near-dapp'
import { createNearActivityHistorySource } from './near-activity-history-source'
import { createNearChainMonitor } from './near-chain-monitor'
import { attestNearRpcEndpoint } from './near-network-attestation'
import { createNearTransferHandlers } from './wallet/near-transfer-messages'
import { nearTransferRouteSpecs } from './wallet/near-transfer-routes'

export const nearChainModule = {
  family: 'near',
  featureFlag: NEAR_CHAIN_FEATURE_FLAG,
  endpoint: {
    attest: attestNearRpcEndpoint
  },
  activity: {
    createHistorySource: createNearActivityHistorySource
  },
  monitor: {
    alarm: NEAR_TRANSACTION_MONITOR_ALARM,
    create: createNearChainMonitor
  },
  wallet: {
    routes: nearTransferRouteSpecs.map(route => ({
      action: route.action,
      parsed: route.parsed,
      keepPayloadAction: route.keepPayloadAction
    })),
    create(ports) {
      const handlers = createNearTransferHandlers(() => ports.readNearTransferController(), ports)
      return {
        prepare: handlers['network/transfer|prepare|near'],
        pending: handlers['network/transfer|pending|near'],
        approve: handlers['network/transfer|approve|near'],
        reject: handlers['network/transfer|reject|near'],
        resume: handlers['network/transfer|resume|near']
      }
    }
  },
  dapp: {
    namespace: 'near',
    approvalActions: ['nearConnect', 'nearTransaction', 'nearMessage'],
    providerError(code: number, message: string) {
      return new NativeTransferProviderError(code as NativeTransferProviderErrorCode, message)
    },
    create: createNearDappModuleHandler
  }
} satisfies ChainModule<'near', Parameters<typeof attestNearRpcEndpoint>>
