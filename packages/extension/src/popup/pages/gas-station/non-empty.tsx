import { useState } from 'react'
import { GasStationBalance } from './components/balance'
import { GasStationHeader } from './components/header'
import { GasStationHistory } from './components/history'
import { GasStationLowBalanceHint } from './components/low-balance-hint'
import { GasStationWithdrawButton } from './components/withdraw-button'
import { GasStationDepositButton } from './deposit-modal/button'
import { GasStationDepositDialog } from './deposit-modal/dialog'
import { GasStationWithdrawDialog } from './withdraw-modal/dialog'
import { isLowGasStationBalance } from './low-balance'

export function GasStationNonEmpty({ balance, scope }: { balance: string; scope: string }) {
  const [depositOpen, setDepositOpen] = useState(false)
  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const [historyRevision, setHistoryRevision] = useState(0)
  const lowBalance = isLowGasStationBalance(balance)
  return (
    <>
      <div className="flex h-full min-h-0 w-full flex-col bg-[#12121C] text-white">
        <GasStationHeader />
        <main className="min-h-0 flex-1 overflow-y-auto px-4">
          <GasStationBalance available={balance} />
          <GasStationHistory key={`${scope}:${historyRevision}`} scope={scope} />
        </main>
        <div className="shrink-0 px-4 pt-4 pb-[19px]">
          {lowBalance && (
            <div className="mb-[14px]">
              <GasStationLowBalanceHint />
            </div>
          )}
          <div className="flex gap-3">
            <GasStationWithdrawButton onClick={() => setWithdrawOpen(true)} />
            <GasStationDepositButton onClick={() => setDepositOpen(true)} />
          </div>
        </div>
      </div>
      <GasStationDepositDialog
        open={depositOpen}
        onOpenChange={setDepositOpen}
        onUpdate={() => setHistoryRevision(value => value + 1)}
      />
      <GasStationWithdrawDialog
        open={withdrawOpen}
        onOpenChange={setWithdrawOpen}
        onUpdate={() => setHistoryRevision(value => value + 1)}
      />
    </>
  )
}
