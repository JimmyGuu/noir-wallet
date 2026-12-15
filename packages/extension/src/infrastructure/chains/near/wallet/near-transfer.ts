import { resolveKeyDomain } from '@/core/accounts/application'
import { parseAccountIndex } from '@/core/accounts/domain/account'
import type { ChainEndpointSettings } from '@/core/chains/chain-endpoint-settings'
import type { ChainHostPorts } from '@/core/chains/module'
import {
  nearSigningAccountIndex,
  readStoredNearImplicitAddress,
  resolveNearTransferSigner
} from '@/core/chains/near'
import { resolveNearSigner } from '@/core/chains/near/access-keys'
import {
  createAssetRegistry,
  createInitialProductChainRegistry,
  getBundledInitialProductAssetDefinitions,
  type AssetDefinitionInput
} from '@/core/chains/registry'
import { resolveNearRuntimeNetworkConfig } from '@/core/chains/solana-near-runtime-config'
import type { KeyDomainSource } from '@/core/keyring/domain'
import { readActiveStorageV2Snapshot } from '@/core/keyring/application/active-storage-v2-snapshot'
import type { TransactionAccountScope } from '@/core/transactions/domain'
import type { AccountNetworkFamily } from '@/core/wallet/account-network-selection'
import {
  IndexedDbStorageV2Repository,
  IndexedDbTransactionRepository
} from '@/infrastructure/persistence/repositories'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import { isStoredAccountNetworkEnabledForSource } from '@/lib/wallet-metadata-storage'
import type { StorageV2ReadRepository } from '@/ports/repositories'
import { createConfiguredNearRpcClient } from '../near-configured-rpc-client'
import { ChromeSessionNearPendingTransferStore } from '../near-pending-transfer-store'
import { NearTransferOrchestrator } from '../near-transfer-orchestrator'
import {
  BackgroundNearTransferController,
  type ActiveNearTransferContext
} from './near-transfer-controller'

type NearTransferStorageRepository = Pick<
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
  repository: NearTransferStorageRepository,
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

export async function loadActiveNearTransferContext(
  repository: NearTransferStorageRepository,
  chainId: string
): Promise<ActiveNearTransferContext | null> {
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
  if (chainAccounts.length !== 1) throw new Error('Active Account has ambiguous NEAR ChainAccounts')
  const chainAccount = chainAccounts[0]
  const account = accounts[0]
  const keyDomain = resolveKeyDomain(snapshot.keyDomains, active.keyDomainId)
  const signing = await resolveNearTransferSigner({
    chainId,
    walletAccountId: account.id,
    identityKind: chainAccount.identity.kind,
    walletKind: keyDomain.source.kind,
    nearKeyType: keyDomain.source.kind === 'private-key' ? keyDomain.source.nearKeyType : undefined,
    implicitAddress: readStoredNearImplicitAddress(snapshot.addresses, chainAccount.id),
    resolveSigner: (walletAccountId, signerChainId, wallet) =>
      resolveNearSigner(keyDomain.id, walletAccountId, signerChainId, wallet)
  })
  const accountIndex =
    signing.resolved?.signer.kind === 'attached-key' || signing.resolved?.scheme === 'ml-dsa-65'
      ? parseAccountIndex(
          nearSigningAccountIndex(
            signing.resolved.signer,
            account.accountIndex,
            keyDomain.source.kind
          )
        )
      : account.accountIndex
  return Object.freeze({
    chainAccount,
    accountIndex,
    keyDomainSource: keyDomain.source,
    publicKey: signing.publicKey
  })
}

export function createBackgroundNearTransferController(
  protocolAssets: readonly AssetDefinitionInput[] = [],
  endpointSettings: ChainEndpointSettings | undefined,
  ports: ChainHostPorts
): BackgroundNearTransferController {
  const network = resolveNearRuntimeNetworkConfig(DEFAULT_NETWORK, endpointSettings)
  const storageRepository = new IndexedDbStorageV2Repository()
  const chains = createInitialProductChainRegistry(DEFAULT_NETWORK)
  const assets = createAssetRegistry(chains, [
    ...getBundledInitialProductAssetDefinitions(DEFAULT_NETWORK),
    ...protocolAssets
  ])
  const rpc = createConfiguredNearRpcClient({ chainId: network.chainId, rpcUrl: network.rpcUrl })
  const signer = ports.createNearSigner(rpc)
  const orchestrator = new NearTransferOrchestrator({
    repository: new IndexedDbTransactionRepository(),
    pendingStore: new ChromeSessionNearPendingTransferStore(),
    signer,
    deriveNearPea: (keyDomainId, accountIndex, signal) =>
      signer.deriveNearPea(keyDomainId, accountIndex, signal),
    rpc,
    assets,
    canBroadcastSigned: scope => isSelectedTransferScope(storageRepository, scope, 'near'),
    onPendingBroadcast: () => ports.scheduleNearMonitorAlarm({ delayInMinutes: 0.1 }),
    onMonitoringRequired: (graph, recovered) => {
      if (recovered || graph.root.intent?.protocol?.provider === 'rhea-cross-chain-dex')
        ports.reportSendBroadcast(graph)
      return ports.scheduleNearMonitorAlarm({ delayInMinutes: 0.1 })
    }
  })
  return new BackgroundNearTransferController({
    orchestrator,
    deriveNearPea: (keyDomainId, accountIndex) => signer.deriveNearPea(keyDomainId, accountIndex),
    loadActiveContext: async () =>
      requireSelectedTransferNetwork(
        await loadActiveNearTransferContext(storageRepository, network.chainId),
        'near'
      ),
    runActiveOperation: operation => ports.runActiveOperation(operation)
  })
}

export { BackgroundNearTransferController } from './near-transfer-controller'
export type {
  ActiveNearTransferContext,
  BackgroundNearTransferControllerOptions,
  BackgroundNearTransferReview
} from './near-transfer-controller'
