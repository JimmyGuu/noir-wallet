import { resolveShieldLoginKind } from '@/core/accounts/confidential-identity'
import {
  getIncognito,
  getNetworkExecutionCapabilities
} from '@/popup/services/account-networks-client'
import type { NearPrivateExecutionWalletSource } from '@/core/chains/near/execution-capability'
import type { NearMessageKeyFacts } from '@/core/chains/near/key-capabilities'
import { getNearMoveChainIds } from '@/core/chains/near/near-incognito-move'
import type { AccountNetworksView } from '@/popup/services/account-networks-client'
import { nearPrivateSwapExecutionAvailable } from '@/popup/services/near-quote-asset-execution'
import { getPrivateTransferChainIds } from '@/popup/services/private-balance-transfer'

const PUBLIC_SWAP_FAMILIES = new Set(['zcash', 'evm', 'bitcoin'])

export interface HomeActionAvailability {
  readonly canDepositWithdraw: boolean
  readonly canDepositWithdrawNear: boolean
  readonly canSwapPublic: boolean
  readonly canSwapPrivate: boolean
}

function nearExecutionSource(account: AccountNetworksView): NearPrivateExecutionWalletSource {
  if (account.walletSource.kind === 'private-key') {
    return {
      kind: 'private-key',
      chainFamily: account.walletSource.chainFamily,
      accountIndex: account.accountIndex
    }
  }
  return { kind: account.walletSource.kind }
}

export function resolveHomeActionAvailability(input: {
  readonly account: AccountNetworksView | null
  readonly mainnet: boolean
  readonly evmOperationsEnabled: boolean
  readonly enabledFlags: readonly string[]
  readonly nearMessageKey?: NearMessageKeyFacts | null
}): HomeActionAvailability {
  const { account } = input
  if (!account) {
    return {
      canDepositWithdraw: false,
      canDepositWithdrawNear: false,
      canSwapPublic: false,
      canSwapPrivate: false
    }
  }
  const canMoveEvm =
    input.evmOperationsEnabled && getPrivateTransferChainIds(account, input.mainnet).length > 0
  const nearSource = nearExecutionSource(account)
  const network = input.mainnet ? 'mainnet' : 'testnet'
  const { transactionNetworks } = getIncognito(account, network)
  const nearNetwork = transactionNetworks.find(entry => entry.chain.family === 'near')
  const nearPrivateSwap = nearPrivateSwapExecutionAvailable({
    enabledFlags: input.enabledFlags,
    walletSource: nearSource,
    privateExecutionAddress: nearNetwork?.privateExecutionAddress,
    mainAddresses: nearNetwork?.addresses.map(address => address.value)
  })
  const canMoveNear =
    Boolean(nearNetwork) &&
    getNearMoveChainIds({
      account,
      mainnet: input.mainnet,
      enabledFlags: input.enabledFlags
    }).length > 0 &&
    nearPrivateSwap
  const canSwapPublic =
    account.networks.some(network => PUBLIC_SWAP_FAMILIES.has(network.chain.family)) ||
    account.networks.some(
      entry =>
        entry.chain.family === 'near' &&
        getNetworkExecutionCapabilities(account, entry.chain.id, 'main', network).transaction
    )
  const blockNearIntents =
    resolveShieldLoginKind(
      { walletSource: account.walletSource, accountIndex: account.accountIndex },
      input.nearMessageKey
    ) === 'near-key-unsupported'
  return {
    canDepositWithdraw: canMoveEvm || (canMoveNear && !blockNearIntents),
    canDepositWithdrawNear: canMoveNear && !blockNearIntents,
    canSwapPublic,
    canSwapPrivate: transactionNetworks.some(entry =>
      entry === nearNetwork ? nearPrivateSwap && !blockNearIntents : input.evmOperationsEnabled
    )
  }
}
