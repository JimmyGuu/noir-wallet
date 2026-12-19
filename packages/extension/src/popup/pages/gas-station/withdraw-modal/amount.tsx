interface GasStationWithdrawAmountProps {
  amount: string
  available: string | null
  onAmountChange: (amount: string) => void
  asset: 'USDT' | 'USDC'
  assets: readonly string[]
  onAssetChange: (asset: 'USDT' | 'USDC') => void
}

export function GasStationWithdrawAmount({
  amount,
  available,
  onAmountChange,
  asset,
  assets,
  onAssetChange
}: GasStationWithdrawAmountProps) {
  return (
    <section className="flex flex-col items-center">
      <div
        className="flex h-8 items-center rounded-lg border border-white/15 bg-white/5 p-[2px]"
        role="group"
        aria-label="Withdrawal asset"
      >
        {(['USDT', 'USDC'] as const).map(option => (
          <button
            key={option}
            type="button"
            disabled={!assets.includes(option)}
            aria-pressed={asset === option}
            onClick={() => onAssetChange(option)}
            className={`h-[26px] rounded-md px-[14px] text-sm font-medium leading-[18px] disabled:cursor-not-allowed disabled:opacity-40 ${
              asset === option ? 'border border-white/10 bg-[#414152] text-white' : 'text-white'
            }`}
          >
            {option}
          </button>
        ))}
      </div>
      <div className="mt-[25px] flex items-center justify-center text-[30px] font-semibold leading-[39px] text-white">
        <span aria-hidden="true">$</span>
        <input
          type="text"
          inputMode="decimal"
          value={amount}
          onChange={event => onAmountChange(event.target.value)}
          placeholder="0.00"
          aria-label="Withdrawal amount in USD including fee"
          className="w-[140px] bg-transparent text-center outline-none placeholder:text-white"
        />
      </div>
      <div className="mt-[9px] flex items-center gap-2 text-xs leading-4 text-[#8B8E93]">
        <span>{available === null ? '—' : `$${available}`}</span>
        <button
          type="button"
          disabled={available === null || !/^\d+(?:\.\d{1,6})?$/.test(available)}
          onClick={() => available !== null && onAmountChange(available)}
          className="rounded-md bg-white/5 px-2 py-0.5 disabled:cursor-not-allowed"
        >
          Max
        </button>
      </div>
    </section>
  )
}
