import { formatSortAddress, formatTimestamp } from '@/lib/format'
import { Skeleton } from '@/popup/components/ui/skeleton'
import { useWalletStore } from '@/store/wallet-store'

import { gasStationApi } from '../api/endpoints'
import { useChains } from '../hooks/use-chains'
import { useHistory } from '../hooks/use-history'
import { gasStationHistoryExplorerUrl } from '../history-explorer'

import { GasStationHistoryItem } from './history-item'

function HistorySkeleton() {
  return (
    <ul role="status" aria-label="Loading history" className="border-t border-white/[0.08]">
      {Array.from({ length: 3 }, (_, index) => (
        <li
          key={index}
          className="flex h-[74px] flex-col justify-center gap-2 border-b border-white/[0.08] px-[3px]"
        >
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-3.5 w-14" />
          </div>
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-3 w-40 bg-white/[0.05]" />
            <Skeleton className="h-3 w-24 bg-white/[0.05]" />
          </div>
        </li>
      ))}
    </ul>
  )
}

export function GasStationHistory({ scope }: { scope: string }) {
  const { result, loading, error, page, setPage } = useHistory(scope)
  const { chains } = useChains(gasStationApi)
  const network = useWalletStore(state => state.currentNetwork)
  const showSkeleton = loading && !result

  return (
    <section className="mt-[46px]">
      <h2 className="px-1 pb-[14px] text-sm font-medium leading-[18px]">History</h2>
      {Boolean(error) && <p role="alert">Unable to load history</p>}
      {showSkeleton && <HistorySkeleton />}
      {!loading && result?.list.length === 0 && <p>No activity yet</p>}
      {!showSkeleton && (
        <>
          <ul className="border-t border-white/[0.08]">
            {result?.list.map(item => {
              const pending =
                item.type === 'deposit'
                  ? item.status === 'REPORTED'
                  : !['SETTLED', 'REJECTED', 'RELEASED'].includes(item.status)
              const label =
                item.type === 'gas_request'
                  ? 'Gas'
                  : item.type === 'withdraw'
                    ? 'Withdraw'
                    : 'Deposit'
              return (
                <GasStationHistoryItem
                  key={item.id}
                  title={`${label}${item.symbol ? ` ${item.symbol}` : ''}`}
                  chain={item.chain}
                  amount={
                    item.type === 'deposit' && item.status === 'REPORTED'
                      ? 'Pending'
                      : `${item.direction === 'in' ? '+' : '-'}$${item.amount_usd}`
                  }
                  detail={
                    item.counterparty
                      ? `${item.direction === 'in' ? 'From' : 'To'}: ${formatSortAddress(item.counterparty)}`
                      : ''
                  }
                  date={formatTimestamp(item.created_at)}
                  loading={pending}
                  explorerUrl={gasStationHistoryExplorerUrl(
                    item.chain,
                    item.tx_hash,
                    chains,
                    network
                  )}
                />
              )
            })}
          </ul>
          {page > 1 && (
            <button type="button" onClick={() => setPage(page - 1)}>
              Previous
            </button>
          )}
          {result?.has_next_page && (
            <button type="button" onClick={() => setPage(page + 1)}>
              Next
            </button>
          )}
        </>
      )}
    </section>
  )
}
