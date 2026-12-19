import { GasStationEmpty } from './empty'
import { GasStationNonEmpty } from './non-empty'
import { useWalletStore } from '@/store/wallet-store'
import {
  gasStationBalanceScope,
  selectGasStationBalance,
  useGasStationBalanceStore
} from '@/store/gas-station-store'
import { useActiveAccountNetworks } from '@/popup/hooks/useActiveAccountNetworks'

export function GasStation() {
  const { activeAccount, contextChanging } = useActiveAccountNetworks()
  const network = useWalletStore(state => state.currentNetwork)
  const walletId = useWalletStore(state => state.currentWalletId)
  const accountId = useWalletStore(state => state.currentAccountId)
  const scope =
    !contextChanging &&
    activeAccount &&
    walletId === activeAccount.walletId &&
    accountId === activeAccount.accountId
      ? gasStationBalanceScope(network, walletId, accountId)
      : null
  const balance = useGasStationBalanceStore(state =>
    scope ? selectGasStationBalance(state, scope) : null
  )
  if (!scope) return null
  if (!balance) {
    return (
      <div role="alert" className="p-4 text-white">
        Gas Station balance is unavailable. Return to Home to refresh it.
      </div>
    )
  }
  return /^0+(?:\.0+)?$/.test(balance.balance) ? (
    <GasStationEmpty />
  ) : (
    <GasStationNonEmpty key={scope} balance={balance.available} scope={scope} />
  )
}
