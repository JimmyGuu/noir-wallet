import { formatFiatAmount } from '@/lib/number-format'
import { useActiveAccountNetworks } from '@/popup/hooks/useActiveAccountNetworks'
import { gasStationBalanceScope } from '@/store/gas-station-store'
import { useWalletStore } from '@/store/wallet-store'
import { gasStationApi } from './api/endpoints'
import { useBalance } from './hooks/use-balance'
import { GasStationIcon } from './icons/pump'

export function GasStationEntry({
  onClick,
  switching
}: {
  onClick: () => void
  switching: boolean
}) {
  const { activeAccount, contextChanging } = useActiveAccountNetworks()
  const network = useWalletStore(state => state.currentNetwork)
  const walletId = useWalletStore(state => state.currentWalletId)
  const accountId = useWalletStore(state => state.currentAccountId)
  const scope =
    !switching &&
    !contextChanging &&
    activeAccount?.walletId === walletId &&
    activeAccount?.accountId === accountId &&
    walletId &&
    accountId
      ? gasStationBalanceScope(network, walletId, accountId)
      : null
  const { balance, loading } = useBalance(gasStationApi, scope)
  const unavailable = !scope || loading || !balance
  const amount = balance ? formatFiatAmount(balance.available, { showSign: true }) : null
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={unavailable}
      className="group wallet-interactive relative w-fit shrink-0 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2 disabled:cursor-not-allowed"
      aria-label={amount ? `Gas Station, ${amount}` : 'Gas Station balance unavailable'}
      aria-busy={Boolean(scope && loading)}
    >
      <div className="flex h-[30px] min-w-[75px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2 text-sm font-normal leading-[18px] text-white">
        <GasStationIcon size={12} className="shrink-0 text-[#BCBCC8]" />
        {loading && scope ? (
          <span className="h-3 w-9 animate-pulse rounded bg-white/20" aria-hidden="true" />
        ) : (
          <span className="whitespace-nowrap">{amount ?? '—'}</span>
        )}
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[42px] left-1/2 z-10 flex h-10 w-[105px] -translate-x-1/2 items-center rounded-lg bg-[#313141] px-[15px] text-sm font-normal leading-[18px] whitespace-nowrap text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus:opacity-100"
      >
        Gas Station
      </div>
    </button>
  )
}
