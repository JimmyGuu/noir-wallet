import { resolveKeyDomain } from '@/core/accounts/application'
import type { ChainEndpointSettings } from '@/core/chains/chain-endpoint-settings'
import type { ChainHostPorts } from '@/core/chains/module'
import {
  createAssetRegistry,
  createInitialProductChainRegistry,
  getBundledInitialProductAssetDefinitions,
  type AssetDefinitionInput
} from '@/core/chains/registry'
import { resolveSolanaRuntimeNetworkConfig } from '@/core/chains/solana-near-runtime-config'
import type { KeyDomainSource } from '@/core/keyring/domain'
import { readActiveStorageV2Snapshot } from '@/core/keyring/application/active-storage-v2-snapshot'
import type { TransactionAccountScope } from '@/core/transactions/domain'
import type { AccountNetworkFamily } from '@/core/wallet/account-network-selection'
import { createConfiguredSolanaRpcClient } from '../solana-configured-rpc-client'
import { ChromeSessionSolanaPendingTransferStore } from '../solana-pending-transfer-store'
import { SolanaTransferOrchestrator } from '../solana-transfer-orchestrator'
import {
  IndexedDbStorageV2Repository,
  IndexedDbTransactionRepository
} from '@/infrastructure/persistence/repositories'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import { isStoredAccountNetworkEnabledForSource } from '@/lib/wallet-metadata-storage'
import type { StorageV2ReadRepository } from '@/ports/repositories'
import {
  BackgroundSolanaTransferController,
  type ActiveSolanaTransferContext
} from './solana-transfer-controller'

type SolanaTransferStorageRepository = Pick<
  StorageV2ReadRepository,
  'getActivePointer' | 'getSnapshot'
>

interface TransferAccountContext {
  readonly chainAccount: {
    readonly scope: {
      readonly keyDomainId: string
      readonly accountId: string
      readonly chainId: string
    }
  }
  readonly keyDomainSource: KeyDomainSource
}

async function requireSelectedTransferNetwork<Context extends TransferAccountContext>(
  context: Context | null,
  family: AccountNetworkFamily
): Promise<Context | null> {
  if (!context) return null
  const { keyDomainId, accountId } = context.chainAccount.scope
  if (
    !(await isStoredAccountNetworkEnabledForSource(
      context.keyDomainSource,
      keyDomainId,
      accountId,
      DEFAULT_NETWORK,
      family,
      context.chainAccount.scope.chainId
    ))
  ) {
    throw new Error('The active Account has not enabled this network')
  }
  return context
}

async function isSelectedTransferScope(
  repository: SolanaTransferStorageRepository,
  scope: TransactionAccountScope,
  family: AccountNetworkFamily
): Promise<boolean> {
  const pointer = await repository.getActivePointer()
  if (!pointer) return false
  const snapshot = await repository.getSnapshot(pointer.generationId)
  if (!snapshot) return false
  if (
    snapshot.manifest.status !== 'verified' ||
    snapshot.manifest.generationId !== pointer.generationId ||
    snapshot.manifest.sourceFingerprint !== pointer.sourceFingerprint
  ) {
    throw new Error('Active Storage V2 generation does not match its pointer')
  }
  const account = snapshot.accounts.find(
    item => item.keyDomainId === scope.keyDomainId && item.id === scope.accountId
  )
  if (!account) return false
  const source = resolveKeyDomain(snapshot.keyDomains, scope.keyDomainId).source
  return isStoredAccountNetworkEnabledForSource(
    source,
    scope.keyDomainId,
    scope.accountId,
    DEFAULT_NETWORK,
    family
  )
}

export async function loadActiveSolanaTransferContext(
  repository: SolanaTransferStorageRepository,
  chainId: string
): Promise<ActiveSolanaTransferContext | null> {
  const snapshot = await readActiveStorageV2Snapshot(repository)
  if (!snapshot) return null
  const active = snapshot.manifest.activeAccount
  if (!active) return null
  const accounts = snapshot.accounts.filter(
    account => account.keyDomainId === active.keyDomainId && account.id === active.accountId
  )
  if (accounts.length !== 1) throw new Error('Active Account metadata is missing or ambiguous')
  const chainAccounts = snapshot.chainAccounts.filter(
    chainAccount =>
      chainAccount.scope.keyDomainId === active.keyDomainId &&
      chainAccount.scope.accountId === active.accountId &&
      chainAccount.scope.chainId === chainId
  )
  if (chainAccounts.length === 0) return null
  if (chainAccounts.length !== 1)
    throw new Error('Active Account has ambiguous Solana ChainAccounts')
  const keyDomain = resolveKeyDomain(snapshot.keyDomains, active.keyDomainId)
  return Object.freeze({
    chainAccount: chainAccounts[0],
    accountIndex: accounts[0].accountIndex,
    keyDomainSource: keyDomain.source
  })
}

export function createBackgroundSolanaTransferController(
  protocolAssets: readonly AssetDefinitionInput[] = [],
  endpointSettings: ChainEndpointSettings | undefined,
  ports: ChainHostPorts
): BackgroundSolanaTransferController {
  const network = resolveSolanaRuntimeNetworkConfig(DEFAULT_NETWORK, endpointSettings)
  const storageRepository = new IndexedDbStorageV2Repository()
  const chains = createInitialProductChainRegistry(DEFAULT_NETWORK)
  const assets = createAssetRegistry(chains, [
    ...getBundledInitialProductAssetDefinitions(DEFAULT_NETWORK),
    ...protocolAssets
  ])
  const orchestrator = new SolanaTransferOrchestrator({
    repository: new IndexedDbTransactionRepository(),
    pendingStore: new ChromeSessionSolanaPendingTransferStore(),
    signer: ports.createSolanaSigner(),
    rpc: createConfiguredSolanaRpcClient({ chainId: network.chainId, rpcUrl: network.rpcUrl }),
    assets,
    canBroadcastSigned: scope => isSelectedTransferScope(storageRepository, scope, 'solana'),
    onPendingBroadcast: () => ports.scheduleSolanaMonitorAlarm({ delayInMinutes: 0.1 }),
    onMonitoringRequired: (graph, recovered) => {
      if (recovered || graph.root.intent?.protocol?.provider === 'rhea-cross-chain-dex')
        ports.reportSendBroadcast(graph)
      return ports.scheduleSolanaMonitorAlarm({ delayInMinutes: 0.1 })
    }
  })
  return new BackgroundSolanaTransferController({
    orchestrator,
    loadActiveContext: async () =>
      requireSelectedTransferNetwork(
        await loadActiveSolanaTransferContext(storageRepository, network.chainId),
        'solana'
      ),
    runActiveOperation: operation => ports.runActiveOperation(operation)
  })
}
