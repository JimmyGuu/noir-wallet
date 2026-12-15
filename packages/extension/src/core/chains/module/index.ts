import type { ChainAccount } from '@/core/accounts/domain'
import type { ChainFeatureFlagValue } from '@/config/multichain-feature-flags'
import type { ChainId } from '@/core/chains/domain'
import type { ChainFamily } from '@/core/chains/registry/capabilities'
import type { ActiveNativeTransferContext } from '@/core/chains/native-transfer-controller'
import type { PortfolioSourceSnapshot } from '@/core/portfolio'
import type {
  DAppSessionAccountProposal,
  DAppSessionAccountSelection
} from '@/core/dapp/dapp-session-accounts'
import type { BitcoinDAppRuntimeMethod } from '@/core/dapp/methods/bitcoin'
import type {
  NativeTransferDAppRuntimeMethod,
  NearDAppRuntimeMethod,
  SolanaDAppRuntimeMethod
} from '@/core/dapp/native-transfer-provider'
import type { KeyDomainId } from '@/core/keyring/domain'
import type {
  LedgerSigningResume,
  NearSigningPreparePayload,
  PreparedSigningCommand,
  SigningCommandId,
  SigningExecution,
  SigningResult
} from '@/core/keyring/ports'
import type { TransactionGraph } from '@/core/transactions/domain'
import type { AnalyticsEventName } from '@/lib/analytics/constants'
import type { TrackOptions } from '@/lib/analytics/types'
import type { AccountNetworksCatalog } from '@/ports/runtime/account-context'
import type { CredentialRepository, StorageV2ReadRepository } from '@/ports/repositories'

export type ChainModuleFamily = Exclude<ChainFamily, 'tron'>

export type ChainDappNamespace = 'bitcoin' | 'evm' | 'near' | 'solana'

export interface ChainSolanaTransferController {
  prepare(intent: unknown, nearIntentsBinding?: unknown): Promise<unknown>
  getPendingApproval(transactionId: string): Promise<unknown>
  approve(transactionId: string, payloadFingerprint: string): Promise<unknown>
  reject(transactionId: string): Promise<unknown>
  resumeBroadcast(transactionId: string): Promise<unknown>
  recoverSignedTransfers(): Promise<{
    readonly attempted: number
    readonly broadcast: number
    readonly pending: number
    readonly errors: number
  }>
}

export interface ChainSolanaDappHandler {
  request(
    request: {
      readonly method: SolanaDAppRuntimeMethod
      readonly params?: readonly unknown[]
    },
    origin: string,
    tab: {
      readonly title?: string
      readonly favIconUrl?: string
      readonly pageUrl?: string
    }
  ): Promise<unknown>
}

export interface ChainSolanaSigner {
  prepare(
    keyDomainId: KeyDomainId,
    payload:
      | {
          readonly kind: 'solana-transaction'
          readonly chainId: ChainId
          readonly accountIndex: number
          readonly transaction: string
        }
      | {
          readonly kind: 'solana-message'
          readonly chainId: ChainId
          readonly accountIndex: number
          readonly message: Uint8Array
        },
    signal?: AbortSignal
  ): Promise<PreparedSigningCommand>
  confirm(
    keyDomainId: KeyDomainId,
    commandId: SigningCommandId,
    signal?: AbortSignal,
    origin?: string
  ): Promise<SigningResult>
  cancel(keyDomainId: KeyDomainId, commandId: SigningCommandId, signal?: AbortSignal): Promise<void>
}

export interface ChainSolanaNativeDapp {
  request(
    request: {
      readonly method: NativeTransferDAppRuntimeMethod
      readonly params?: readonly unknown[]
    },
    origin: string,
    tab: {
      readonly title?: string
      readonly favIconUrl?: string
      readonly pageUrl?: string
    }
  ): Promise<unknown>
  notifyAccountsChanged(origin?: string): Promise<void>
  prepareSessionAccountSelection(origin: string): Promise<DAppSessionAccountProposal>
  resolveSessionAccountSelection(
    proposal: DAppSessionAccountProposal,
    selectedIds: readonly string[]
  ): Promise<DAppSessionAccountSelection>
  getSessionAccounts(origin: string): Promise<readonly string[]>
}

export interface ChainSolanaNativeDappInput {
  readonly chainId: string
  readonly chainName: string
  readonly repository: Pick<StorageV2ReadRepository, 'getActivePointer' | 'getSnapshot'>
  readonly loadActiveContext: () => Promise<ActiveNativeTransferContext | null>
}

export interface ChainBitcoinTransferController {
  prepare(
    intent: unknown,
    nearIntentsBinding?: unknown,
    feeTier?: unknown,
    addressType?: unknown,
    feeRateSatsPerVbyte?: unknown,
    rheaSwapBinding?: unknown
  ): Promise<unknown>
  getPendingApproval(transactionId: string): Promise<unknown>
  approve(transactionId: string, payloadFingerprint: string): Promise<unknown>
  getExternalSigningRequest(transactionId: string): Promise<unknown>
  submitExternalSignature(
    transactionId: string,
    payloadFingerprint: string,
    signedPsbtBase64: string
  ): Promise<unknown>
  reject(transactionId: string): Promise<unknown>
  resumeBroadcast(transactionId: string): Promise<unknown>
}

export interface ChainBitcoinDappHandler {
  request(
    request: {
      readonly method: BitcoinDAppRuntimeMethod
      readonly params?: readonly unknown[]
    },
    origin: string,
    tab: {
      readonly title?: string
      readonly favIconUrl?: string
      readonly pageUrl?: string
    }
  ): Promise<unknown>
}

export interface ChainNearTransferController {
  prepare(intent: unknown, nearIntentsBinding?: unknown): Promise<unknown>
  getPendingApproval(transactionId: string): Promise<unknown>
  approve(transactionId: string, payloadFingerprint: string): Promise<unknown>
  reject(transactionId: string): Promise<unknown>
  resumeBroadcast(transactionId: string): Promise<unknown>
  recoverSignedTransfers(): Promise<{
    readonly attempted: number
    readonly broadcast: number
    readonly pending: number
    readonly errors: number
  }>
}

export interface ChainNearDappHandler {
  request(
    request: {
      readonly method: NearDAppRuntimeMethod
      readonly params?: readonly unknown[]
    },
    origin: string,
    tab: {
      readonly title?: string
      readonly favIconUrl?: string
      readonly pageUrl?: string
    }
  ): Promise<unknown>
}

export interface ChainNearSigner {
  prepare(
    keyDomainId: KeyDomainId,
    payload: NearSigningPreparePayload,
    signal?: AbortSignal
  ): Promise<PreparedSigningCommand>
  confirm(
    keyDomainId: KeyDomainId,
    commandId: SigningCommandId,
    signal?: AbortSignal,
    origin?: string,
    execution?: SigningExecution,
    resume?: LedgerSigningResume<NearSigningPreparePayload>
  ): Promise<SigningResult>
  cancel(keyDomainId: KeyDomainId, commandId: SigningCommandId, signal?: AbortSignal): Promise<void>
  deriveNearPea(
    keyDomainId: KeyDomainId,
    accountIndex: number,
    signal?: AbortSignal
  ): Promise<Readonly<{ readonly address: string }>>
}

export interface ChainNearNativeDapp {
  request(
    request: {
      readonly method: NativeTransferDAppRuntimeMethod
      readonly params?: readonly unknown[]
    },
    origin: string,
    tab: {
      readonly title?: string
      readonly favIconUrl?: string
      readonly pageUrl?: string
    }
  ): Promise<unknown>
  notifyAccountsChanged(origin?: string): Promise<void>
  prepareSessionAccountSelection(origin: string): Promise<DAppSessionAccountProposal>
  resolveSessionAccountSelection(
    proposal: DAppSessionAccountProposal,
    selectedIds: readonly string[]
  ): Promise<DAppSessionAccountSelection>
  getSessionAccounts(origin: string): Promise<readonly string[]>
}

export interface ChainNearNativeDappInput {
  readonly chainId: string
  readonly chainName: string
  readonly repository: Pick<StorageV2ReadRepository, 'getActivePointer' | 'getSnapshot'>
  readonly loadActiveContext: () => Promise<ActiveNativeTransferContext | null>
}

export interface ChainEvmSigner {
  prepare(
    keyDomainId: KeyDomainId,
    payload: unknown,
    signal?: AbortSignal
  ): Promise<PreparedSigningCommand>
  confirm(
    keyDomainId: KeyDomainId,
    commandId: SigningCommandId,
    signal?: AbortSignal
  ): Promise<SigningResult>
  cancel(keyDomainId: KeyDomainId, commandId: SigningCommandId, signal?: AbortSignal): Promise<void>
  deriveGlobalPea(
    keyDomainId: KeyDomainId,
    addressIndex: number,
    signal?: AbortSignal
  ): Promise<{ readonly address: string }>
}

export interface ChainEvmExternalSigner {
  resolve(chainAccount: ChainAccount): Promise<{
    readonly derivationPath: string
    readonly masterFingerprintHex?: string
    readonly address: string
  }>
}

export interface ChainEvmHardwareSignerInput {
  readonly storageRepository: Pick<StorageV2ReadRepository, 'getActivePointer' | 'getSnapshot'>
  readonly credentialRepository: CredentialRepository
  readonly network: 'mainnet' | 'testnet'
}

export interface ChainMonitorAlarmOptions {
  readonly delayInMinutes?: number
  readonly when?: number
}

export interface ChainHostPorts {
  readSolanaTransferController(): ChainSolanaTransferController | null
  readSolanaDappHandler(): ChainSolanaDappHandler | null
  readNearTransferController(): ChainNearTransferController | null
  readNearDappHandler(): ChainNearDappHandler | null
  readChainEndpointSettings(): unknown
  trackEvent(name: AnalyticsEventName, options?: TrackOptions): void
  hasUnlockSession(): Promise<boolean>
  runActiveOperation<T>(operation: () => Promise<T>): Promise<T>
  requestExternalApproval(
    origin: string,
    action: string,
    data?: unknown
  ): Promise<{ readonly approved: boolean; readonly requestId: string }>
  createSolanaSigner(rpc?: unknown): ChainSolanaSigner
  createSolanaNativeDapp(input: ChainSolanaNativeDappInput): ChainSolanaNativeDapp
  createNearSigner(rpc?: unknown): ChainNearSigner
  createNearNativeDapp(input: ChainNearNativeDappInput): ChainNearNativeDapp
  scheduleSolanaMonitorAlarm(options: ChainMonitorAlarmOptions): Promise<void>
  clearSolanaMonitorAlarm(): Promise<void>
  readBitcoinTransferController(): ChainBitcoinTransferController | null
  readBitcoinDappHandler(): ChainBitcoinDappHandler | null
  scheduleBitcoinMonitorAlarm(options: ChainMonitorAlarmOptions): Promise<void>
  clearBitcoinMonitorAlarm(): Promise<void>
  notifyBitcoinBalanceChanged(scope: {
    readonly keyDomainId: string
    readonly accountId: string
  }): Promise<void>
  scheduleNearMonitorAlarm(options: ChainMonitorAlarmOptions): Promise<void>
  clearNearMonitorAlarm(): Promise<void>
  reportSendBroadcast(graph: TransactionGraph): void
  readEvmTransferRouter(): unknown
  readEvmTransferCatalog(): Promise<AccountNetworksCatalog | null>
  createEvmSigner(): ChainEvmSigner
  createEvmHardwareSigner(input: ChainEvmHardwareSignerInput): ChainEvmExternalSigner
  scheduleEvmMonitorAlarm(options: ChainMonitorAlarmOptions): Promise<void>
  clearEvmMonitorAlarm(): Promise<void>
  hasEvmMonitorAlarm(): Promise<boolean>
  scheduleNearIntentsMonitorAlarm(options: ChainMonitorAlarmOptions): Promise<void>
  recordRheaSwapBroadcast(graph: TransactionGraph): Promise<void>
  notifyActivityUpdated(): void
  readEvmMonitorNetworks(): readonly unknown[]
  readEvmDappRuntime(): unknown
  readEvmDappSessionStorage(): {
    get(keys: string | null): Promise<Record<string, unknown>>
    set(items: Record<string, unknown>): Promise<void>
    remove(keys: string | string[]): Promise<void>
  }
}

export interface ChainWalletRouteSpec {
  readonly action: string
  readonly parsed?: boolean
  readonly keepPayloadAction?: boolean
  readonly restoreActionFrom?: string
}

export type ChainWalletHandler = (
  message: unknown,
  sender?: unknown,
  sendResponse?: (response?: unknown) => void
) => unknown

export interface ChainWalletHandlers {
  readonly [action: string]: ChainWalletHandler | undefined
}

export interface ChainDappRequest {
  readonly method: string
  readonly params?: unknown
}

export interface ChainDappHandler {
  request(request: ChainDappRequest, origin: string, tab?: unknown): Promise<unknown>
}

export interface ChainMonitor {
  init(): Promise<unknown>
  handleAlarm(): Promise<unknown>
}

export interface ChainPortfolioContributor<TRead = unknown> {
  readSource(input: TRead): PortfolioSourceSnapshot
}

export interface ChainActivityContributor {
  readonly [name: string]: unknown
}

export interface ChainModule<
  F extends ChainModuleFamily = ChainModuleFamily,
  TAttest extends readonly unknown[] = readonly unknown[],
  TPortfolioRead = unknown,
  TChainTip extends readonly unknown[] = readonly unknown[],
  TZeroIndexerProbe extends readonly unknown[] = readonly unknown[]
> {
  readonly family: F
  readonly featureFlag: ChainFeatureFlagValue
  readonly endpoint?: {
    attest(...input: TAttest): Promise<void>
  }
  readonly portfolio?: ChainPortfolioContributor<TPortfolioRead>
  readonly chainTip?: {
    read(...input: TChainTip): Promise<number>
  }
  readonly zeroIndexer?: {
    probe(...input: TZeroIndexerProbe): Promise<number>
  }
  readonly activity?: ChainActivityContributor
  readonly monitor?: {
    readonly alarm: string
    create(ports: ChainHostPorts): ChainMonitor
  }
  readonly wallet?: {
    readonly routes: readonly ChainWalletRouteSpec[]
    create(ports: ChainHostPorts): ChainWalletHandlers
  }
  readonly dapp?: {
    readonly namespace: ChainDappNamespace
    readonly approvalActions: readonly string[]
    providerError(code: number, message: string): Error
    create(ports: ChainHostPorts): ChainDappHandler
  }
}
