import type { ChainEndpointSettings } from '@/core/chains/chain-endpoint-settings'
import type { ChainDappHandler, ChainHostPorts } from '@/core/chains/module'
import { resolveSolanaRuntimeNetworkConfig } from '@/core/chains/solana-near-runtime-config'
import { dappManager } from '@/core/dapp/dapp-manager'
import {
  NativeTransferProviderError,
  type SolanaDAppRuntimeMethod
} from '@/core/dapp/native-transfer-provider'
import type { KeyDomainSource } from '@/core/keyring/domain'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import { isStoredAccountNetworkEnabledForSource } from '@/lib/wallet-metadata-storage'
import type { AccountNetworkFamily } from '@/core/wallet/account-network-selection'
import { IndexedDbStorageV2Repository } from '@/infrastructure/persistence/repositories'
import { createConfiguredSolanaRpcClient } from '../solana-configured-rpc-client'
import { parseSolanaPublicKey } from '../solana-rpc-codecs'
import { loadActiveSolanaTransferContext } from '../wallet/solana-transfer'
import { BackgroundSolanaDAppHandler } from './solana-dapp-handler'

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

export function createSolanaDappModuleHandler(ports: ChainHostPorts): ChainDappHandler {
  return {
    async request(request, origin, tab) {
      const handler = ports.readSolanaDappHandler()
      if (!handler) throw new Error('Solana dApp runtime is unavailable')
      const params = Array.isArray(request.params) ? request.params : undefined
      return handler.request(
        {
          method: request.method as SolanaDAppRuntimeMethod,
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

export function createBackgroundSolanaDAppHandler(
  endpointSettings: ChainEndpointSettings | undefined,
  ports: ChainHostPorts
): BackgroundSolanaDAppHandler {
  const network = resolveSolanaRuntimeNetworkConfig(DEFAULT_NETWORK, endpointSettings)
  const storageRepository = new IndexedDbStorageV2Repository()
  const rpc = createConfiguredSolanaRpcClient({ chainId: network.chainId, rpcUrl: network.rpcUrl })
  return new BackgroundSolanaDAppHandler({
    analytics: ports.trackEvent,
    native: ports.createSolanaNativeDapp({
      chainId: network.chainId,
      chainName: network.displayName,
      repository: storageRepository,
      loadActiveContext: async () =>
        filterEnabledDAppContext(
          await loadActiveSolanaTransferContext(storageRepository, network.chainId),
          'solana'
        )
    }),
    network,
    signer: ports.createSolanaSigner(rpc),
    rpc,
    requestApproval: (origin, action, data) => ports.requestExternalApproval(origin, action, data),
    runActiveOperation: operation => ports.runActiveOperation(operation),
    loadAuthorizedAccount: async origin => {
      if (!(await ports.hasUnlockSession())) {
        throw new NativeTransferProviderError(4100, 'Unlock Noir Wallet before signing.')
      }
      const context = await filterEnabledDAppContext(
        await loadActiveSolanaTransferContext(storageRepository, network.chainId),
        'solana'
      )
      if (!context || context.chainAccount.identity.kind !== 'account-identifier') {
        throw new NativeTransferProviderError(4100, 'The active wallet has no Solana account.')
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
        throw new NativeTransferProviderError(4100, 'This site is not authorized for Solana.')
      }
      return Object.freeze({
        context,
        reference,
        address: parseSolanaPublicKey(context.chainAccount.identity.value)
      })
    }
  })
}
