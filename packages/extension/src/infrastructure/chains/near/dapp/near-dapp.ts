import type { ChainEndpointSettings } from '@/core/chains/chain-endpoint-settings'
import type { ChainDappHandler, ChainHostPorts } from '@/core/chains/module'
import { parseNearAccountId } from '@/core/chains/near'
import { resolveNearRuntimeNetworkConfig } from '@/core/chains/solana-near-runtime-config'
import { dappManager } from '@/core/dapp/dapp-manager'
import {
  NativeTransferProviderError,
  type NearDAppRuntimeMethod
} from '@/core/dapp/native-transfer-provider'
import type { KeyDomainSource } from '@/core/keyring/domain'
import type { AccountNetworkFamily } from '@/core/wallet/account-network-selection'
import { IndexedDbStorageV2Repository } from '@/infrastructure/persistence/repositories'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import { isStoredAccountNetworkEnabledForSource } from '@/lib/wallet-metadata-storage'
import { createConfiguredNearRpcClient } from '../near-configured-rpc-client'
import { loadActiveNearTransferContext } from '../wallet/near-transfer'
import { BackgroundNearDAppHandler } from './near-dapp-handler'

async function filterEnabledDAppContext<
  T extends {
    readonly chainAccount: {
      readonly scope: {
        readonly keyDomainId: string
        readonly accountId: string
        readonly chainId: string
      }
    }
    readonly keyDomainSource: KeyDomainSource
  }
>(context: T | null, family: AccountNetworkFamily): Promise<T | null> {
  if (!context) return null
  return (await isStoredAccountNetworkEnabledForSource(
    context.keyDomainSource,
    context.chainAccount.scope.keyDomainId,
    context.chainAccount.scope.accountId,
    DEFAULT_NETWORK,
    family,
    context.chainAccount.scope.chainId
  ))
    ? context
    : null
}

export function createNearDappModuleHandler(ports: ChainHostPorts): ChainDappHandler {
  return {
    async request(request, origin, tab) {
      const handler = ports.readNearDappHandler()
      if (!handler) throw new Error('NEAR dApp runtime is unavailable')
      const params = Array.isArray(request.params) ? request.params : undefined
      return handler.request(
        {
          method: request.method as NearDAppRuntimeMethod,
          ...(params === undefined ? {} : { params })
        },
        origin,
        tab as {
          readonly title?: string
          readonly favIconUrl?: string
          readonly pageUrl?: string
        }
      )
    }
  }
}

export function createBackgroundNearDAppHandler(
  endpointSettings: ChainEndpointSettings | undefined,
  ports: ChainHostPorts
): BackgroundNearDAppHandler {
  const network = resolveNearRuntimeNetworkConfig(DEFAULT_NETWORK, endpointSettings)
  const storageRepository = new IndexedDbStorageV2Repository()
  const rpc = createConfiguredNearRpcClient({ chainId: network.chainId, rpcUrl: network.rpcUrl })
  return new BackgroundNearDAppHandler({
    analytics: ports.trackEvent,
    native: ports.createNearNativeDapp({
      chainId: network.chainId,
      chainName: network.displayName,
      repository: storageRepository,
      loadActiveContext: async () =>
        filterEnabledDAppContext(
          await loadActiveNearTransferContext(storageRepository, network.chainId),
          'near'
        )
    }),
    network,
    signer: ports.createNearSigner(rpc),
    rpc,
    requestApproval: (origin, action, data) => ports.requestExternalApproval(origin, action, data),
    runActiveOperation: operation => ports.runActiveOperation(operation),
    loadAuthorizedAccount: async origin => {
      if (!(await ports.hasUnlockSession())) {
        throw new NativeTransferProviderError(4100, 'Unlock Noir Wallet before signing.')
      }
      const context = await filterEnabledDAppContext(
        await loadActiveNearTransferContext(storageRepository, network.chainId),
        'near'
      )
      if (!context || context.chainAccount.identity.kind !== 'account-identifier') {
        throw new NativeTransferProviderError(4100, 'The active wallet has no NEAR account.')
      }
      const reference = Object.freeze({
        walletId: context.chainAccount.scope.keyDomainId,
        accountId: context.chainAccount.scope.accountId
      })
      const authorization = await dappManager.getChainAuthorization(origin, network.chainId)
      if (
        !authorization?.accounts.some(
          account =>
            account.walletId === reference.walletId && account.accountId === reference.accountId
        )
      ) {
        throw new NativeTransferProviderError(4100, 'This site is not authorized for NEAR.')
      }
      return Object.freeze({
        context,
        reference,
        address: parseNearAccountId(context.chainAccount.identity.value)
      })
    }
  })
}
