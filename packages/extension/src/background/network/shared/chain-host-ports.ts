import { accountContextTransition } from '@/background/account/account-context-transition'
import { dappHandler } from '@/background/dapp/shared/dapp-handler'
import {
  isDAppNetworkEnabled,
  listDAppChainAccounts
} from '@/background/dapp/shared/dapp-chain-account-catalog'
import { BackgroundNativeTransferDAppHandler } from '@/background/dapp/shared/native-transfer-dapp-handler'
import { solanaLedgerSigningBridge } from '@/background/hardware/ledger-signing-bridge'
import { reportBackgroundSendBroadcast } from '@/background/platform/analytics/send-broadcast'
import { trackEvent } from '@/background/platform/analytics/reporter'
import { credentialSession } from '@/background/wallet/session/credential-session'
import type { ChainHostPorts, ChainSolanaSigner } from '@/core/chains/module'
import { dappManager } from '@/core/dapp/dapp-manager'
import { SOLANA_TRANSACTION_MONITOR_ALARM } from '@/core/transactions/monitor-alarms'
import { BITCOIN_TRANSACTION_MONITOR_ALARM } from '@/infrastructure/chains/bitcoin'
import { parseSolanaPublicKey, type SolanaReadRpc } from '@/infrastructure/chains/solana'
import { SolanaMultichainSigningClient } from '@/infrastructure/keyring/multichain/solana-signing-client'
import { notifyBalanceChanged } from '@/store/balance/updates'

type SolanaSignerRpc = Pick<
  SolanaReadRpc,
  'assertExpectedChain' | 'getAddressLookupTable' | 'getFeeForMessage' | 'simulateTransaction'
>

export function createChainHostPorts(overrides: Partial<ChainHostPorts> = {}): ChainHostPorts {
  const ports: ChainHostPorts = {
    readSolanaTransferController: () => null,
    readSolanaDappHandler: () => null,
    readChainEndpointSettings: () => undefined,
    trackEvent,
    hasUnlockSession: () => credentialSession.hasUnlockSession(),
    runActiveOperation: operation => accountContextTransition.runActiveOperation(operation),
    requestExternalApproval: (origin, action, data) =>
      dappHandler.requestExternalApproval(origin, action, data),
    createSolanaSigner(rpc?: unknown): ChainSolanaSigner {
      return new SolanaMultichainSigningClient({
        credentials: credentialSession,
        ledger: solanaLedgerSigningBridge,
        ...(rpc === undefined ? {} : { rpc: rpc as SolanaSignerRpc })
      })
    },
    createSolanaNativeDapp(input) {
      return new BackgroundNativeTransferDAppHandler({
        analytics: trackEvent,
        providerId: 'solana',
        familyName: 'Solana',
        chainId: input.chainId,
        chainName: input.chainName,
        iconChain: 'solana',
        connectApprovalAction: 'solanaConnect',
        manager: dappManager,
        approval: dappHandler,
        loadActiveContext: input.loadActiveContext,
        listAccounts: () =>
          listDAppChainAccounts({
            repository: input.repository,
            chainId: input.chainId,
            family: 'solana',
            isNetworkEnabled: isDAppNetworkEnabled,
            resolveAddress: ({ chainAccount }) =>
              chainAccount.identity.kind === 'account-identifier'
                ? parseSolanaPublicKey(chainAccount.identity.value)
                : null
          }),
        hasUnlockSession: () => credentialSession.hasUnlockSession(),
        runActiveOperation: operation => accountContextTransition.runActiveOperation(operation),
        parseAddress: parseSolanaPublicKey
      })
    },
    async scheduleSolanaMonitorAlarm(options) {
      await chrome.alarms.create(SOLANA_TRANSACTION_MONITOR_ALARM, {
        ...(options.delayInMinutes === undefined ? {} : { delayInMinutes: options.delayInMinutes }),
        ...(options.when === undefined ? {} : { when: options.when })
      })
    },
    async clearSolanaMonitorAlarm() {
      await chrome.alarms.clear(SOLANA_TRANSACTION_MONITOR_ALARM)
    },
    readBitcoinTransferController: () => null,
    readBitcoinDappHandler: () => null,
    async scheduleBitcoinMonitorAlarm(options) {
      await chrome.alarms.create(BITCOIN_TRANSACTION_MONITOR_ALARM, {
        ...(options.delayInMinutes === undefined ? {} : { delayInMinutes: options.delayInMinutes }),
        ...(options.when === undefined ? {} : { when: options.when })
      })
    },
    async clearBitcoinMonitorAlarm() {
      await chrome.alarms.clear(BITCOIN_TRANSACTION_MONITOR_ALARM)
    },
    notifyBitcoinBalanceChanged(scope) {
      return notifyBalanceChanged(scope, 'bitcoin')
    },
    reportSendBroadcast(graph) {
      reportBackgroundSendBroadcast(graph)
    }
  }
  return { ...ports, ...overrides }
}
