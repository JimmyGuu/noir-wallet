import {
  getEvmNetworkConfig,
  getEvmAnkrHistoryBlockchain,
  type EvmNetworkConfig
} from '@/config/networks'
import type { Network } from '@/types'
import { createEvmBlockscoutHistoryClient } from './evm-blockscout-history-client'
import { createConfiguredEvmRpcClient } from './evm-configured-rpc-client'
import type {
  EvmActivityHistorySource,
  ReadEvmAddressActivityInput,
  FindEvmConfirmedReplacementInput
} from './evm-indexed-activity'
import { createEvmAnkrHistoryClient, type EvmAnkrHistoryChain } from './evm-ankr-history-client'
import {
  createCachedEvmAnkrHistoryBatchSource,
  createCachedEvmActivityHistorySource,
  createCachedOnlyEvmActivityHistorySource
} from './evm-cached-history-source'

const evmHistoryApiOrigin =
  typeof __EVM_HISTORY_API_ORIGIN__ === 'string' ? __EVM_HISTORY_API_ORIGIN__ : ''

export { createConfiguredEvmRpcClient } from './evm-configured-rpc-client'
export { attestEvmRpcEndpoint, type AttestEvmRpcEndpointInput } from './evm-network-attestation'
export { evmChainModule } from './module'
export { BackgroundEvmTransactionMonitor, createEvmChainMonitor } from './evm-chain-monitor'
export { evmTransferRouteSpecs } from './wallet/evm-transfer-routes'
export { createEvmTransferHandlers } from './wallet/evm-transfer-messages'
export { createEvmConfirmationEstimateHandlers } from './wallet/evm-confirmation-estimate-messages'
export { mapEvmWalletRuntimeError } from './wallet/evm-wallet-runtime-error'
export { createBackgroundEvmTransferAssetRegistry } from './wallet/evm-transfer-assets'
export {
  BackgroundEvmTransferController,
  type BackgroundEvmExternalSigningRequest,
  type BackgroundEvmTransferControllerOptions,
  type BackgroundEvmTransferReview
} from './wallet/evm-transfer-controller'
export {
  BackgroundEvmTransferRouter,
  type BackgroundEvmTransferRouteController,
  type BackgroundEvmTransferRouterOptions
} from './wallet/evm-transfer-router'
export {
  createBackgroundEvmTransferController,
  createBackgroundEvmTransferOrchestrator,
  createBackgroundEvmTransferRuntime,
  hasBackgroundEvmTransferCapability,
  type BackgroundEvmTransferRuntime
} from './wallet/evm-transfer'
export {
  BackgroundEvmDAppHandler,
  mapEvmTransactionPreparationError,
  mapLedgerMessageSigningError,
  type BackgroundEvmDAppHandlerOptions,
  type DAppChainAccountDescriptor,
  type EvmDAppExecutionIdentity,
  type EvmDAppPrivateTransferInput,
  type EvmDAppPrivateTransferPort,
  type EvmDAppPrivateTransferPreparation,
  type EvmDAppRequest,
  type EvmDAppSendQueueBlock,
  type EvmDAppTabInfo
} from './dapp/evm-dapp-handler'
export { EvmDAppOriginRuntime } from './dapp/evm-dapp-origin-runtime'
export {
  ChromeSessionEvmDAppOperationStore,
  type EvmDAppOperationRecord,
  type EvmDAppSessionStorage
} from './dapp/evm-dapp-operation-store'
export { createEvmDappModuleHandler } from './dapp/evm-dapp-module'

const EVM_HISTORY_ASSET_KEY = 'all-erc20-v1'

function resolveHistoryApiUrl(config: EvmNetworkConfig): string | undefined {
  return getEvmAnkrHistoryBlockchain(config.chainId) ? undefined : config.historyApiUrl
}

export function createConfiguredEvmActivityHistorySource(
  network: Network,
  configuredNetwork: EvmNetworkConfig = getEvmNetworkConfig(network)
): EvmActivityHistorySource | undefined {
  const config = configuredNetwork
  const nativeAssetId = `${config.chainId}/slip44:${config.nativeCurrency.slip44Reference}`
  if (evmHistoryApiOrigin && getEvmAnkrHistoryBlockchain(config.chainId)) {
    const ankr = createEvmAnkrHistoryClient(evmHistoryApiOrigin, [
      { chainId: config.chainId, nativeAssetId }
    ])
    const readAddressActivityWithMetadata = async (input: ReadEvmAddressActivityInput) => {
      const result = (
        await ankr.readAddressActivities([{ chainId: config.chainId, ...input }], input.signal)
      ).get(config.chainId)
      if (!result || 'error' in result || 'incomplete' in result) {
        throw result && 'error' in result ? result.error : new Error('Missing Ankr history result')
      }
      return { items: result.items, hasMore: result.hasMore ?? false }
    }
    return createCachedEvmActivityHistorySource({
      chainId: config.chainId,
      trackedAssetKey: EVM_HISTORY_ASSET_KEY,
      source: Object.freeze({
        readAddressActivity: async (input: ReadEvmAddressActivityInput) =>
          (await readAddressActivityWithMetadata(input)).items,
        readAddressActivityWithMetadata,
        findConfirmedReplacement: (input: FindEvmConfirmedReplacementInput) =>
          ankr.findConfirmedReplacement(config.chainId, input)
      })
    })
  }
  const rpc = createConfiguredEvmRpcClient(network, config)
  const readFinalizedBlockNumber = (signal?: AbortSignal) => rpc.getFinalizedBlockNumber(signal)
  const historyApiUrl = resolveHistoryApiUrl(config)

  if (historyApiUrl) {
    const source = createEvmBlockscoutHistoryClient({
      chainId: config.chainId,
      apiUrl: historyApiUrl,
      nativeAssetId,
      readFinalizedBlockNumber
    })
    return createCachedEvmActivityHistorySource({
      chainId: config.chainId,
      trackedAssetKey: EVM_HISTORY_ASSET_KEY,
      source
    })
  }

  return undefined
}

export function createEvmActivityHistoryBatchReader(configs: readonly EvmNetworkConfig[]) {
  if (!evmHistoryApiOrigin) return undefined
  const chains: EvmAnkrHistoryChain[] = configs
    .filter(config => getEvmAnkrHistoryBlockchain(config.chainId))
    .map(config => ({
      chainId: config.chainId,
      nativeAssetId: `${config.chainId}/slip44:${config.nativeCurrency.slip44Reference}`
    }))
  if (chains.length === 0) return undefined
  return Object.freeze({
    chainIds: new Set(chains.map(chain => chain.chainId)),
    ...createCachedEvmAnkrHistoryBatchSource({
      source: createEvmAnkrHistoryClient(evmHistoryApiOrigin, chains),
      trackedAssetKeys: new Map(chains.map(chain => [chain.chainId, EVM_HISTORY_ASSET_KEY]))
    })
  })
}

export function createEvmActivityHistoryReader(
  network: Network,
  configuredNetwork: EvmNetworkConfig = getEvmNetworkConfig(network)
): EvmActivityHistorySource {
  return (
    createConfiguredEvmActivityHistorySource(network, configuredNetwork) ??
    createCachedOnlyEvmActivityHistorySource({ chainId: configuredNetwork.chainId })
  )
}

export type {
  EvmActivityHistorySource,
  EvmConfirmedReplacement,
  FindEvmConfirmedReplacementInput,
  ReadEvmAddressActivityInput
} from './evm-indexed-activity'

export { readEvmPortfolioSource, type ReadEvmPortfolioInput } from './evm-balance-reader'
export { parseEvmAccountBinding, type EvmAccountBinding } from './evm-account'
export { readErc20Metadata } from './evm-erc20-metadata-reader'
export {
  deriveEvmFeeTierQuote,
  deriveEvmLegacyFeeQuote,
  areEvmFeeSelectionsEqual,
  formatEvmPriorityFeeGwei,
  formatEvmWeiAsGwei,
  parseEvmFeeSelection,
  parseEvmPriorityFeeGwei,
  type EvmFeeSelection,
  type EvmFeeTierQuote
} from './evm-fee-tier'
export {
  ChromeUserEvmAssetCatalogRepository,
  getUserEvmAssetCatalogStorageKey,
  parseUserEvmAssetCatalogSnapshot,
  type UserEvmAssetCatalogRepository
} from './chrome-user-evm-asset-catalog'
export {
  ChromeDetectedEvmAssetCatalogRepository,
  getDetectedEvmAssetCatalogStorageKey,
  parseDetectedEvmAssetCatalogSnapshot
} from './chrome-detected-evm-asset-catalog'
export {
  EvmTokenDiscoveryClient,
  type EvmTokenDiscoverySource,
  type DetectedEvmTokenCandidate
} from './evm-token-discovery-client'
export {
  UserEvmAssetCoordinator,
  type UserEvmAssetCoordinatorOptions
} from './user-evm-asset-coordinator'
export {
  EvmPortfolioCoordinator,
  loadActiveEvmPortfolioContext,
  type ActiveEvmPortfolioContext,
  type ActiveEvmPortfolioSource,
  type EvmPortfolioStorageRepository,
  type EvmPortfolioCoordinatorOptions
} from './evm-portfolio-coordinator'
export {
  EVM_TRANSACTION_ERROR_CODES,
  EvmTransactionError,
  assertEvmTransferFresh,
  assertEvmSigningSummaryMatchesPrepared,
  buildEvmCancelTransaction,
  buildEvmContractCall,
  buildEvmNonceRecoveryTransaction,
  buildEvmSpeedUpTransaction,
  buildEvmTransfer,
  estimateBuiltEvmTransactionFee,
  estimateEvmContractCallFee,
  estimateEvmTransferFee,
  computeEvmSigningPayloadFingerprint,
  createEvmSigningSummary,
  createEvmSigningPreparePayload,
  parseEvmContractCallIntent,
  parseEvmTransferIntent,
  parsePreparedEvmTransfer,
  type BuildEvmContractCallInput,
  type EvmReviewedFeeBudget,
  type BuildEvmCancelInput,
  type BuildEvmNonceRecoveryInput,
  type BuildEvmSpeedUpInput,
  type BuildEvmTransferInput,
  type EvmContractCallIntent,
  type EvmFeeEstimate,
  type EvmEip1559Transaction,
  type EvmTransactionErrorCode,
  type EvmSigningPreparePayload,
  type EvmTransferIntent,
  type PeaEvmExecutionAccount,
  type PreparedEvmTransfer
} from './evm-transaction-builder'
export {
  broadcastSignedEvmTransaction,
  observeEvmTransaction,
  type BroadcastSignedEvmTransactionInput,
  type EvmTransactionObservation
} from './evm-transaction-observer'
export {
  assertSignedEvmTransactionMatchesPrepared,
  createKeystoneSignedEvmTransaction,
  serializePreparedEvmUnsignedTransaction,
  type SignedEvmTransactionEnvelope
} from './evm-signed-transaction'
export {
  createEvmTransactionSegmentEvent,
  type CreateEvmTransactionSegmentEventInput
} from './evm-transaction-lifecycle'
export { createEvmTransferGraph, type CreateEvmTransferGraphInput } from './evm-transaction-graph'
export {
  ChromeSessionEvmPendingTransferStore,
  parsePendingEvmTransfer,
  type AwaitingApprovalEvmTransfer,
  type AwaitingExternalSignatureEvmTransfer,
  type EvmExternalSignerBinding,
  type EvmPendingTransferStore,
  type PendingEvmTransfer,
  type PendingEvmSigningTransfer,
  type SignedPendingEvmTransfer
} from './evm-pending-transfer-store'
export {
  EvmTransferOrchestrator,
  type ApproveEvmTransferInput,
  type ContinueEvmTransferInput,
  type EvmExternalSignatureRequired,
  type EvmExternalSigningRequest,
  type EvmTransferApprovalResult,
  type EvmTransferOrchestratorOptions,
  type EvmTransferSigningPort,
  type EvmTransferSubmission,
  type PreparedEvmTransferApproval,
  type PrepareEvmTransferInput,
  type PrepareEvmCancelInput,
  type EvmNonceRecoveryState,
  type SubmitEvmExternalSignatureInput
} from './evm-transfer-orchestrator'
export { isEvmSpeedUpReplacement } from './evm-speed-up'
export {
  EvmTransactionMonitor,
  type EvmTransactionMonitorOptions,
  type EvmTransactionMonitorResult
} from './evm-transaction-monitor'
export {
  EVM_RPC_ERROR_CODES,
  EvmRpcError,
  type EvmBalanceRpc,
  type EvmBroadcastRpc,
  type EvmContractRpc,
  type EvmDAppReadRpc,
  type EvmDAppRpcCall,
  type EvmLatestBlockFee,
  type EvmRpcBlockTag,
  type EvmRpcCall,
  type EvmRpcErrorCode,
  type EvmTransactionReceipt,
  type EvmTransactionLocation,
  type EvmTransactionRpc
} from './evm-rpc-client'
export { hasObservedEvmReceipt } from './evm-indexed-activity'
export {
  deleteHistoryCache,
  deleteHistoryCacheByAccountScope,
  listEvmHistoryCacheByScope
} from './evm-activity-history-cache'
export { BASE_ACROSS_CHAIN_ID, createBaseAcrossReceiptHistory } from './evm-base-across-receipts'
export {
  formatSpendingCap,
  parseSpendingCapInput,
  unlimitedSpendingCapRaw
} from './erc20-approve-amount'
export { decodeErc20CalldataRequest } from './evm-contract-call-classification'
export { decodeEvmPermitReview } from './evm-permit-review'
export { evmTypedDataJsonForDigest } from './evm-typed-data-copy'
export { EvmTokenDiscoverySchedule } from './evm-token-discovery-schedule'
export { resolvePreferredEvmPortfolioRpc } from './evm-portfolio-batch'
