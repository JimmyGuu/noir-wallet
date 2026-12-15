import { SOLANA_CHAIN_FEATURE_FLAG } from '@/config/multichain-feature-flags'
import type { ChainModule } from '@/core/chains/module'
import {
  NativeTransferProviderError,
  type NativeTransferProviderErrorCode
} from '@/core/dapp/native-transfer-provider'
import { SOLANA_TRANSACTION_MONITOR_ALARM } from '@/core/transactions/monitor-alarms'
import { createSolanaDappModuleHandler } from './dapp/solana-dapp'
import { attestSolanaRpcEndpoint } from './solana-network-attestation'
import { createSolanaChainMonitor } from './solana-chain-monitor'
import { createSolanaTransferHandlers } from './wallet/solana-transfer-messages'
import { solanaTransferRouteSpecs } from './wallet/solana-transfer-routes'

export const solanaChainModule = {
  family: 'solana',
  featureFlag: SOLANA_CHAIN_FEATURE_FLAG,
  endpoint: {
    attest: attestSolanaRpcEndpoint
  },
  monitor: {
    alarm: SOLANA_TRANSACTION_MONITOR_ALARM,
    create: createSolanaChainMonitor
  },
  wallet: {
    routes: solanaTransferRouteSpecs.map(route => ({
      action: route.action,
      parsed: route.parsed,
      keepPayloadAction: route.keepPayloadAction
    })),
    create(ports) {
      const handlers = createSolanaTransferHandlers(
        () => ports.readSolanaTransferController(),
        ports
      )
      return {
        prepare: handlers['network/transfer|prepare|solana'],
        pending: handlers['network/transfer|pending|solana'],
        approve: handlers['network/transfer|approve|solana'],
        reject: handlers['network/transfer|reject|solana'],
        resume: handlers['network/transfer|resume|solana']
      }
    }
  },
  dapp: {
    namespace: 'solana',
    approvalActions: ['solanaConnect', 'solanaTransaction', 'solanaMessage'],
    providerError(code: number, message: string) {
      return new NativeTransferProviderError(code as NativeTransferProviderErrorCode, message)
    },
    create: createSolanaDappModuleHandler
  }
} satisfies ChainModule<'solana', Parameters<typeof attestSolanaRpcEndpoint>>
