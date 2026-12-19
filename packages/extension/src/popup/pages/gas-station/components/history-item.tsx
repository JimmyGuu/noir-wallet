import { HistoryExternalIcon } from '../icons/history-external'
import { HistoryLoadingIcon } from '../icons/history-loading'

type HistoryItemProps = {
  title: string
  chain?: string | null
  amount: string
  detail: string
  date: string
  loading?: boolean
  explorerUrl?: string
}

export function GasStationHistoryItem({
  title,
  chain,
  amount,
  detail,
  date,
  loading = false,
  explorerUrl = ''
}: HistoryItemProps) {
  return (
    <li className="wallet-interactive relative -mx-1 flex h-[74px] flex-col justify-center gap-2 rounded-md border-b border-white/[0.08] px-[7px] text-sm font-medium leading-[18px] hover:bg-white/[0.05] active:bg-white/10">
      <div className="flex items-center justify-between gap-2">
        <span className={`min-w-0 truncate ${loading ? 'pl-[19px] text-[#6284F5]' : ''}`}>
          {title}
          {chain ? <span className="text-[#8B8E93]">{` · ${chain.toUpperCase()}`}</span> : null}
        </span>
        <span className="shrink-0">{amount}</span>
      </div>
      <div className="flex items-center justify-between gap-2 text-[#A7A9AF]">
        <span className="min-w-0 truncate">{detail}</span>
        <span className="flex shrink-0 items-center gap-1">
          {date}
          {explorerUrl ? (
            <a
              href={explorerUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="View on explorer"
              className="inline-flex text-[#A7A9AF] hover:text-white"
            >
              <HistoryExternalIcon />
            </a>
          ) : null}
        </span>
      </div>
      {loading && (
        <span
          className="absolute left-1 top-[17px] text-[#6284F5]"
          role="status"
          aria-label="Loading transaction"
        >
          <HistoryLoadingIcon />
        </span>
      )}
    </li>
  )
}
