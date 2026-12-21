import type { ChainEndpointSettings } from '@/core/chains/chain-endpoint-settings'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import { resolveNearRuntimeNetworkConfig } from '@/core/chains/solana-near-runtime-config'
import { parseNearAccountId } from '@/core/chains/near'
import { dappManager } from '@/core/dapp/dapp-manager'
import { createConfiguredNearRpcClient } from '@/infrastructure/chains/near'
import { IndexedDbStorageV2Repository } from '@/infrastructure/persistence/repositories'

import { accountContextTransition } from './account-context-transition'
import { credentialSession } from './credential-session'
import { createNearSigner } from './native-signing'
import { dappHandler } from './dapp-handler'
import { BackgroundNativeTransferDAppHandler } from './native-transfer-dapp-handler'
import { BackgroundNearDAppHandler } from './near-dapp-handler'
import { loadActiveNearTransferContext } from './near-transfer'
import {
  filterEnabledDAppContext,
  isDAppNetworkEnabled,
  listDAppChainAccounts
} from './dapp-chain-account-catalog'

export function createBackgroundNearDAppHandler(
  endpointSettings?: ChainEndpointSettings
): BackgroundNearDAppHandler {
  const network = resolveNearRuntimeNetworkConfig(DEFAULT_NETWORK, endpointSettings)
  const storageRepository = new IndexedDbStorageV2Repository()
  const native = new BackgroundNativeTransferDAppHandler({
    providerId: 'near',
    familyName: 'NEAR',
    chainId: network.chainId,
    chainName: network.displayName,
    iconChain: 'near',
    connectApprovalAction: 'nearConnect',
    manager: dappManager,
    approval: dappHandler,
    loadActiveContext: async () =>
      filterEnabledDAppContext(
        await loadActiveNearTransferContext(storageRepository, network.chainId),
        'near'
      ),
    listAccounts: () =>
      listDAppChainAccounts({
        repository: storageRepository,
        chainId: network.chainId,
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
  const rpc = createConfiguredNearRpcClient({ chainId: network.chainId, rpcUrl: network.rpcUrl })
  return new BackgroundNearDAppHandler({
    native,
    network,
    rpc,
    signer: createNearSigner(rpc),
    requestApproval: (origin, action, data) =>
      dappHandler.requestExternalApproval(origin, action, data),
    runActiveOperation: operation => accountContextTransition.runActiveOperation(operation),
    loadAuthorizedAccount: origin => native.loadAuthorizedAccount(origin)
  })
}
