import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { DatePicker } from '../ui/date-picker'
import type { Network } from '@/types'
import { resyncZcashWallet } from '@/popup/services/zcash-settings-client'
import { zcashWalletRuntimeClient } from '@/popup/services/zcash-wallet-runtime-client'
import dayjs from '@/lib/dayjs'
import {
  formatBirthdayResyncHint,
  getBirthdayDateFromBlockTimestamp,
  getUtcDayStartTimestamp,
  type BirthdayHeightSource
} from '@/lib/zcash-birthday'
import { classifyError } from '@/lib/errors'
import {
  isValidZcashBirthdayHeight,
  parseZcashBirthdayHeightInput
} from '@/core/wallet/birthday-height'

type ResyncEditMode = 'height' | 'date'

interface ResyncZcashContentProps {
  walletId: string
  accountId: string
  birthdayHeight: number
  network: Network
  requiredOnNetwork?: Network
  beforeResync?: () => Promise<void>
  isActive: () => boolean
  onResynced: () => void
  close: () => void
}

export function ResyncZcashContent({
  walletId,
  accountId,
  birthdayHeight,
  network,
  requiredOnNetwork,
  beforeResync,
  isActive,
  onResynced,
  close
}: ResyncZcashContentProps) {
  const [editMode, setEditMode] = useState<ResyncEditMode>('height')
  const [resolvedHeight, setResolvedHeight] = useState(birthdayHeight)
  const [editHeight, setEditHeight] = useState(birthdayHeight > 0 ? birthdayHeight.toString() : '')
  const [syncDate, setSyncDate] = useState<dayjs.Dayjs | null>(null)
  const [heightSource, setHeightSource] = useState<BirthdayHeightSource>('none')
  const [blockTimestamp, setBlockTimestamp] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lifetime = useRef<AbortController | null>(null)
  const requestInFlight = useRef(false)
  const parsedHeight = parseZcashBirthdayHeightInput(editHeight)

  useLayoutEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const signal = lifetime.current?.signal
    const canLoad = () => signal && !signal.aborted && isActive()

    const load = async () => {
      if (!canLoad()) return
      let height = birthdayHeight
      let source: BirthdayHeightSource = birthdayHeight > 0 ? 'stored' : 'none'

      if (height <= 0 && requiredOnNetwork === undefined) {
        const resolved = await zcashWalletRuntimeClient.resolveBirthdayHeight(walletId, accountId)
        height = resolved.height
        source = resolved.source
      }

      if (!canLoad()) return

      if (height <= 0) {
        setResolvedHeight(0)
        setEditHeight('')
        setSyncDate(null)
        setHeightSource('none')
        setBlockTimestamp(null)
        return
      }

      setResolvedHeight(height)
      setEditHeight(height.toString())
      setHeightSource(source)

      if (source === 'fallback') {
        setSyncDate(null)
        setBlockTimestamp(null)
        return
      }

      try {
        const timestamp = await zcashWalletRuntimeClient.getBlockTime(height)
        if (!canLoad()) return
        setBlockTimestamp(timestamp)
        setSyncDate(getBirthdayDateFromBlockTimestamp(timestamp))
      } catch {
        if (canLoad()) {
          setSyncDate(null)
          setBlockTimestamp(null)
        }
      }
    }

    void load().catch(error => {
      if (canLoad()) setError(classifyError(error).userMessage)
    })
  }, [walletId, accountId, birthdayHeight, requiredOnNetwork, isActive])

  const handleResync = async () => {
    const signal = lifetime.current?.signal
    const canSubmit = () => signal && !signal.aborted && isActive()
    if (!canSubmit() || requestInFlight.current) return
    requestInFlight.current = true
    setError(null)
    setIsLoading(true)

    try {
      let height: number

      if (editMode === 'date') {
        if (!syncDate) {
          height = resolvedHeight
        } else {
          const timestamp = getUtcDayStartTimestamp(syncDate)
          height = await zcashWalletRuntimeClient.getBlockByTime(timestamp)
        }
      } else {
        if (parsedHeight === null) {
          setError('Enter a valid whole-number Zcash block height.')
          return
        }
        height = parsedHeight
      }

      if (!canSubmit()) return
      if (!isValidZcashBirthdayHeight(height)) {
        setError('Enter a valid whole-number Zcash block height.')
        return
      }

      if (beforeResync) {
        await beforeResync()
        if (!canSubmit()) return
      }
      await resyncZcashWallet({ walletId, accountId, birthdayHeight: height, requiredOnNetwork })
      if (canSubmit()) onResynced()
    } catch (error) {
      if (canSubmit()) setError(classifyError(error).userMessage)
    } finally {
      requestInFlight.current = false
      if (canSubmit()) setIsLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="p-3 bg-warning-surface rounded-lg border border-warning/20">
        <p className="text-xs text-warning">
          Full resync rebuilds every Zcash account in this wallet. Choose a start before the
          earliest Zcash transaction in any account.
        </p>
      </div>

      <div>
        <div className="flex gap-3 mb-3">
          <button
            className={`text-xs font-medium px-3 py-1.5 rounded-full transition-colors ${
              editMode === 'height'
                ? 'bg-primary/15 text-primary'
                : 'bg-card text-muted hover:text-text'
            }`}
            onClick={() => {
              setEditMode('height')
              setError(null)
            }}
          >
            Birthday Height
          </button>
          <button
            className={`text-xs font-medium px-3 py-1.5 rounded-full transition-colors ${
              editMode === 'date'
                ? 'bg-primary/15 text-primary'
                : 'bg-card text-muted hover:text-text'
            }`}
            onClick={() => {
              setEditMode('date')
              setError(null)
            }}
          >
            By Date
          </button>
        </div>

        {editMode === 'height' ? (
          <>
            <Input
              type="text"
              inputMode="numeric"
              aria-label="Zcash resync block height"
              value={editHeight}
              onChange={e => {
                setEditHeight(e.target.value)
                setError(null)
              }}
              placeholder="e.g. 1000000"
              className="h-[46px] rounded-xl"
            />
            {editHeight && parsedHeight === null && (
              <p role="alert" className="mt-1.5 text-xs text-destructive">
                Enter a valid whole-number Zcash block height.
              </p>
            )}
            <p className="text-xs text-muted mt-1.5">
              {requiredOnNetwork !== undefined && !isValidZcashBirthdayHeight(resolvedHeight)
                ? 'Enter the earliest wallet birthday height or select a date.'
                : formatBirthdayResyncHint(resolvedHeight, blockTimestamp, heightSource)}
            </p>
          </>
        ) : (
          <>
            <DatePicker
              value={syncDate}
              onChange={setSyncDate}
              ariaLabel="Wallet creation date"
              minDate={dayjs(network === 'mainnet' ? '2018-10-01' : '2018-01-01')}
              placeholder="Select wallet creation date"
            />
          </>
        )}
      </div>

      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}

      <div className="flex gap-3 pt-1">
        <Button variant="outline" onClick={close} disabled={isLoading} className="flex-1 h-[45px]">
          Cancel
        </Button>
        <Button
          variant="destructive"
          onClick={handleResync}
          isLoading={isLoading}
          disabled={
            editMode === 'height'
              ? parsedHeight === null
              : !syncDate && !isValidZcashBirthdayHeight(resolvedHeight)
          }
          className="flex-1 h-[45px]"
        >
          Resync
        </Button>
      </div>
    </div>
  )
}
