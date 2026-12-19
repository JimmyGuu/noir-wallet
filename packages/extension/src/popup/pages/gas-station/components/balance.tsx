import { useEffect, useState } from 'react'
import { formatFiatAmount } from '@/lib/number-format'
import { useSettingsStore } from '@/store/settings-store'
import { GasStationIcon } from '../icons/pump'
import { PriorityInfoIcon } from '../icons/priority-info'

export function GasStationBalance({ available }: { available: string }) {
  const priorityUse = useSettingsStore(state => state.gasStationPriorityUse)
  const setPriorityUse = useSettingsStore(state => state.setGasStationPriorityUse)
  const [hydrated, setHydrated] = useState(() => useSettingsStore.persist.hasHydrated())

  useEffect(() => {
    if (useSettingsStore.persist.hasHydrated()) {
      setHydrated(true)
      return
    }
    void useSettingsStore.persist.rehydrate()
    return useSettingsStore.persist.onFinishHydration(() => {
      setHydrated(true)
    })
  }, [])

  return (
    <section className="flex flex-col items-center pt-6">
      <div className="flex size-14 items-center justify-center rounded-full bg-[#00D18A]/20 text-[#00D18A]">
        <GasStationIcon />
      </div>
      <p className="mt-5 text-[32px] font-medium leading-[42px]">
        {formatFiatAmount(available, { showSign: true })}
      </p>
      <h2 className="text-sm font-medium leading-[18px] text-[#A7A9AF]">Gas Balance</h2>
      <div className="mt-5 flex items-center gap-1">
        <span className="text-xs leading-4">Priority use</span>
        <span className="text-[#8B8E93]" title="Priority use">
          <PriorityInfoIcon />
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={priorityUse}
          aria-label="Priority use"
          disabled={!hydrated}
          onClick={() => setPriorityUse(!priorityUse)}
          className={`ml-1 flex h-5 w-8 items-center rounded-full p-0.5 ${
            priorityUse ? 'justify-end bg-[#00D18A]' : 'justify-start bg-white/10'
          } disabled:opacity-60`}
        >
          <span className="size-4 rounded-full bg-white" />
        </button>
      </div>
    </section>
  )
}
