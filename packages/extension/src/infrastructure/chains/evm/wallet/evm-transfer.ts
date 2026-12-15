import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import {
  findBuiltinEvmNetworkConfig,
  getEvmNetworkConfig,
  type EvmNetworkConfig
} from '@/config/networks'
import type { ChainHostPorts } from '@/core/chains/module'
import {
  createInitialProductChainRegistry,
  parseChainId,
  type AssetDefinitionInput
} from '@/core/chains/registry'
import type { KeyDomainSource } from '@/core/keyring/domain'
import type { AccountNetworkFamily } from '@/core/wallet/account-network-selection'
import { ChromeSessionEvmPendingTransferStore } from '../evm-pending-transfer-store'
import { createConfiguredEvmRpcClient } from '../evm-configured-rpc-client'
import {
  EvmTransferOrchestrator,
  type EvmTransferOrchestratorOptions
} from '../evm-transfer-orchestrator'
import { loadActiveEvmPortfolioContext } from '../evm-portfolio-coordinator'
import { parseEvmAccountBinding } from '../evm-account'
import {
  IndexedDbCredentialRepository,
  IndexedDbStorageV2Repository,
  IndexedDbTransactionRepository
} from '@/infrastructure/persistence/repositories'
import { isStoredAccountNetworkEnabledForSource } from '@/lib/wallet-metadata-storage'
import {
  BackgroundEvmTransferController,
  type BackgroundEvmTransferControllerOptions
} from './evm-transfer-controller'
import { BackgroundEvmTransferRouter } from './evm-transfer-router'
import { readEvmTokenAllowance } from '../evm-token-allowance'
import { createBackgroundEvmTransferAssetRegistry } from './evm-transfer-assets'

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

export { BackgroundEvmTransferController } from './evm-transfer-controller'
export { BackgroundEvmTransferRouter } from './evm-transfer-router'
export type {
  BackgroundEvmExternalSigningRequest,
  BackgroundEvmTransferControllerOptions,
  BackgroundEvmTransferReview
} from './evm-transfer-controller'
export type {
  BackgroundEvmTransferRouteController,
  BackgroundEvmTransferRouterOptions
} from './evm-transfer-router'

export interface BackgroundEvmTransferRuntime {
  readonly router: BackgroundEvmTransferRouter | null
  readonly activeController: BackgroundEvmTransferController | null
  readonly controllers: ReadonlyMap<string, BackgroundEvmTransferController>
}

export function createBackgroundEvmTransferOrchestrator(
  ports: ChainHostPorts,
  network: EvmNetworkConfig = getEvmNetworkConfig(DEFAULT_NETWORK),
  userEvmAssets: readonly AssetDefinitionInput[] = [],
  assertSpeedUpAllowed?: EvmTransferOrchestratorOptions['assertSpeedUpAllowed']
): EvmTransferOrchestrator {
  const assets = createBackgroundEvmTransferAssetRegistry(network, userEvmAssets)
  const scheduleMonitor = async () => {
    const existing = await ports.hasEvmMonitorAlarm()
    await Promise.all([
      existing ? Promise.resolve() : ports.scheduleEvmMonitorAlarm({ delayInMinutes: 0.1 }),
      ports.scheduleNearIntentsMonitorAlarm({ delayInMinutes: 0.1 })
    ])
  }
  return new EvmTransferOrchestrator({
    repository: new IndexedDbTransactionRepository(),
    pendingStore: new ChromeSessionEvmPendingTransferStore(),
    signer: ports.createEvmSigner(),
    rpc: createConfiguredEvmRpcClient(DEFAULT_NETWORK, network),
    assets,
    networkMode: DEFAULT_NETWORK,
    assertSpeedUpAllowed,
    onPendingBroadcast: scheduleMonitor,
    onBroadcastAccepted: (graph, recovered) => {
      if (recovered || graph.root.intent?.protocol?.provider === 'rhea-cross-chain-dex')
        ports.reportSendBroadcast(graph)
      return ports.recordRheaSwapBroadcast(graph)
    },
    onMonitoringRequired: scheduleMonitor
  })
}

export function hasBackgroundEvmTransferCapability(
  network: EvmNetworkConfig = getEvmNetworkConfig(DEFAULT_NETWORK)
): boolean {
  const additional = findBuiltinEvmNetworkConfig(DEFAULT_NETWORK, network.chainId) ? [] : [network]
  const chains = createInitialProductChainRegistry(DEFAULT_NETWORK, additional)
  const chain = chains.resolve(network.chainId)
  return (
    chain.capabilities.transaction.status === 'available' &&
    chain.capabilities.transaction.actions.includes('native-transfer') &&
    chain.capabilities.transaction.actions.includes('token-transfer')
  )
}

export function createBackgroundEvmTransferController(
  ports: ChainHostPorts,
  network: EvmNetworkConfig = getEvmNetworkConfig(DEFAULT_NETWORK),
  userEvmAssets: readonly AssetDefinitionInput[] = [],
  validateRheaSwapQuote?: BackgroundEvmTransferControllerOptions['validateRheaSwapQuote'],
  assertSpeedUpAllowed?: EvmTransferOrchestratorOptions['assertSpeedUpAllowed']
): BackgroundEvmTransferController {
  const storageRepository = new IndexedDbStorageV2Repository()
  const externalSigner = ports.createEvmHardwareSigner({
    storageRepository,
    credentialRepository: new IndexedDbCredentialRepository(),
    network: DEFAULT_NETWORK
  })
  const peaSigner = ports.createEvmSigner()
  const allowanceRpc = createConfiguredEvmRpcClient(DEFAULT_NETWORK, network)
  return new BackgroundEvmTransferController({
    validateRheaSwapQuote,
    orchestrator: createBackgroundEvmTransferOrchestrator(
      ports,
      network,
      userEvmAssets,
      assertSpeedUpAllowed
    ),
    readTokenAllowance: (token, owner, spender) =>
      readEvmTokenAllowance(allowanceRpc, token, owner, spender),
    loadActiveContext: async () =>
      requireSelectedTransferNetwork(
        await loadActiveEvmPortfolioContext(storageRepository, network.chainId),
        'evm'
      ),
    resolveExternalSigner: chainAccount => externalSigner.resolve(chainAccount),
    runActiveOperation: operation => ports.runActiveOperation(operation),
    resolvePrivateExecutionAccount: async context => {
      const binding = parseEvmAccountBinding(
        context.chainAccount,
        context.chainAccount.scope.chainId
      )
      const pea = await peaSigner.deriveGlobalPea(
        context.chainAccount.scope.keyDomainId,
        binding.addressIndex
      )
      return Object.freeze({
        kind: 'pea' as const,
        address: pea.address,
        addressIndex: binding.addressIndex
      })
    }
  })
}

export function createBackgroundEvmTransferRuntime(
  ports: ChainHostPorts,
  networks: readonly EvmNetworkConfig[],
  activeNetwork: EvmNetworkConfig,
  userEvmAssets: readonly AssetDefinitionInput[] = [],
  validateRheaSwapQuote?: BackgroundEvmTransferControllerOptions['validateRheaSwapQuote'],
  assertSpeedUpAllowed?: EvmTransferOrchestratorOptions['assertSpeedUpAllowed']
): BackgroundEvmTransferRuntime {
  const capableNetworks = networks.filter(hasBackgroundEvmTransferCapability)
  const controllers = new Map(
    capableNetworks.map(
      network =>
        [
          parseChainId(network.chainId).id,
          createBackgroundEvmTransferController(
            ports,
            network,
            userEvmAssets,
            validateRheaSwapQuote,
            assertSpeedUpAllowed
          )
        ] as const
    )
  )
  if (controllers.size !== capableNetworks.length) {
    throw new Error('Duplicate EVM transfer network')
  }
  const activeController = controllers.get(parseChainId(activeNetwork.chainId).id) ?? null
  return Object.freeze({
    controllers,
    router:
      controllers.size === 0
        ? null
        : new BackgroundEvmTransferRouter({
            controllers,
            pendingStore: new ChromeSessionEvmPendingTransferStore(),
            transactions: new IndexedDbTransactionRepository()
          }),
    activeController
  })
}
