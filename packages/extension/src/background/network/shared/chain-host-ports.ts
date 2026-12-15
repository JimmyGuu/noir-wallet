import { accountContextTransition } from '@/background/account/account-context-transition'
import { dappHandler } from '@/background/dapp/shared/dapp-handler'
import {
  isDAppNetworkEnabled,
  listDAppChainAccounts
} from '@/background/dapp/shared/dapp-chain-account-catalog'
import { BackgroundNativeTransferDAppHandler } from '@/background/dapp/shared/native-transfer-dapp-handler'
import {
  nearLedgerSigningBridge,
  solanaLedgerSigningBridge
} from '@/background/hardware/ledger-signing-bridge'
import { reportBackgroundSendBroadcast } from '@/background/platform/analytics/send-broadcast'
import { trackEvent } from '@/background/platform/analytics/reporter'
import { credentialSession } from '@/background/wallet/session/credential-session'
import type { ChainHostPorts, ChainNearSigner, ChainSolanaSigner } from '@/core/chains/module'
import { dappManager } from '@/core/dapp/dapp-manager'
import { getEvmNetworkConfigs } from '@/config/networks'
import { parseNearAccountId } from '@/core/chains/near'
import {
  EVM_TRANSACTION_MONITOR_ALARM,
  NEAR_TRANSACTION_MONITOR_ALARM,
  SOLANA_TRANSACTION_MONITOR_ALARM
} from '@/core/transactions/monitor-alarms'
import { BITCOIN_TRANSACTION_MONITOR_ALARM } from '@/infrastructure/chains/bitcoin'
import type { NearReadRpc } from '@/infrastructure/chains/near'
import { EvmMultichainSigningClient } from '@/infrastructure/keyring/multichain/evm-signing-client'
import { HardwareEvmSigningContextResolver } from '@/infrastructure/keyring/hardware-evm-signing-context'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import { request } from '@/lib/runtime-request'
import {
  NEAR_INTENTS_TRANSACTION_MONITOR_ALARM,
  recordRheaSwapGraphBroadcast
} from '@/services/swap/dispatch'
import { parseSolanaPublicKey, type SolanaReadRpc } from '@/infrastructure/chains/solana'
import {
  NearMultichainSigningClient,
  readNearFullAccessKey
} from '@/infrastructure/keyring/multichain/near-signing-client'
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
    readNearTransferController: () => null,
    readNearDappHandler: () => null,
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
    createNearSigner(rpc?: unknown): ChainNearSigner {
      const nearRpc = rpc as Pick<NearReadRpc, 'getAccessKey'> | undefined
      return new NearMultichainSigningClient({
        credentials: credentialSession,
        ledger: nearLedgerSigningBridge,
        ...(nearRpc === undefined
          ? {}
          : {
              readAccessKey: readNearFullAccessKey((accountId, publicKey, signal) =>
                nearRpc.getAccessKey(accountId, publicKey, signal)
              )
            })
      })
    },
    createNearNativeDapp(input) {
      return new BackgroundNativeTransferDAppHandler({
        analytics: trackEvent,
        providerId: 'near',
        familyName: 'NEAR',
        chainId: input.chainId,
        chainName: input.chainName,
        iconChain: 'near',
        connectApprovalAction: 'nearConnect',
        manager: dappManager,
        approval: dappHandler,
        loadActiveContext: input.loadActiveContext,
        listAccounts: () =>
          listDAppChainAccounts({
            repository: input.repository,
            chainId: input.chainId,
            family: 'near',
            isNetworkEnabled: isDAppNetworkEnabled,
            resolveAddress: ({ chainAccount }) =>
              chainAccount.identity.kind === 'account-identifier'
                ? parseNearAccountId(chainAccount.identity.value)
                : null
          }),
        hasUnlockSession: () => credentialSession.hasUnlockSession(),
        runActiveOperation: operation => accountContextTransition.runActiveOperation(operation),
        parseAddress: parseNearAccountId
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
    async scheduleNearMonitorAlarm(options) {
      await chrome.alarms.create(NEAR_TRANSACTION_MONITOR_ALARM, {
        ...(options.delayInMinutes === undefined ? {} : { delayInMinutes: options.delayInMinutes }),
        ...(options.when === undefined ? {} : { when: options.when })
      })
    },
    async clearNearMonitorAlarm() {
      await chrome.alarms.clear(NEAR_TRANSACTION_MONITOR_ALARM)
    },
    reportSendBroadcast(graph) {
      reportBackgroundSendBroadcast(graph)
    },
    readEvmTransferRouter: () => null,
    readEvmTransferCatalog: async () => null,
    createEvmSigner() {
      return new EvmMultichainSigningClient({ credentials: credentialSession })
    },
    createEvmHardwareSigner(input) {
      return new HardwareEvmSigningContextResolver({
        storageRepository: input.storageRepository,
        credentialRepository: input.credentialRepository,
        credentials: credentialSession,
        network: input.network
      })
    },
    async scheduleEvmMonitorAlarm(options) {
      await chrome.alarms.create(EVM_TRANSACTION_MONITOR_ALARM, {
        ...(options.delayInMinutes === undefined ? {} : { delayInMinutes: options.delayInMinutes }),
        ...(options.when === undefined ? {} : { when: options.when })
      })
    },
    async clearEvmMonitorAlarm() {
      await chrome.alarms.clear(EVM_TRANSACTION_MONITOR_ALARM)
    },
    async hasEvmMonitorAlarm() {
      return Boolean(await chrome.alarms.get(EVM_TRANSACTION_MONITOR_ALARM))
    },
    async scheduleNearIntentsMonitorAlarm(options) {
      await chrome.alarms.create(NEAR_INTENTS_TRANSACTION_MONITOR_ALARM, {
        ...(options.delayInMinutes === undefined ? {} : { delayInMinutes: options.delayInMinutes }),
        ...(options.when === undefined ? {} : { when: options.when })
      })
    },
    recordRheaSwapBroadcast(graph) {
      return recordRheaSwapGraphBroadcast(graph)
    },
    notifyActivityUpdated() {
      void request({ type: 'activity/updated' }).catch(() => {})
    },
    readEvmMonitorNetworks() {
      return getEvmNetworkConfigs(DEFAULT_NETWORK)
    },
    readEvmDappRuntime: () => null,
    readEvmDappSessionStorage() {
      return {
        get: keys => chrome.storage.session.get(keys),
        set: items => chrome.storage.session.set(items),
        remove: keys => chrome.storage.session.remove(keys)
      }
    }
  }
  return { ...ports, ...overrides }
}
