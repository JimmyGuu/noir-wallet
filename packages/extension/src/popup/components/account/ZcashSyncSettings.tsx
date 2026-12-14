import { useCallback, useId, useState } from 'react'
import { Icon } from '@iconify/react'
import dayjs from '@/lib/dayjs'
import type { ZcashHistoryJob, ZcashHistoryStatus } from '@/lib/zcash-history-extension'
import {
  useZcashHistoryMonth,
  useZcashHistoryStatus,
  type ZcashHistoryScope
} from '@/popup/hooks/useZcashHistoryExtension'
import { InlineError } from '../common/InlineError'
import { Button } from '../ui/button'
import { DateCalendar, type CalendarDayState } from '../ui/date-calendar'
import { Skeleton } from '../ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs'
import { ResyncZcashContent } from './AccountModals'

type Props = ZcashHistoryScope & {
  birthdayHeight: number
  initialHistoryDay: string | null
  onHistoryDayChange: (day: string | null) => void
  close: () => void
  onResynced: () => void
}

function HistoryProgress({ job }: { job: ZcashHistoryJob }) {
  const progressId = useId()
  if (job.state === 'incompatible') return null

  const title = {
    running: 'Scanning earlier history',
    paused: 'Earlier history scan paused',
    complete: 'Earlier history scan complete'
  }[job.state]
  const checked = job.nextHeight - job.startHeight
  const total = job.endExclusive - job.startHeight
  const complete = job.state === 'complete'

  return (
    <div className={complete ? undefined : 'space-y-2 rounded-lg border border-border bg-card p-3'}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
        <p id={progressId} role="status" className="flex items-center gap-1.5 font-medium">
          {complete && (
            <Icon icon="lucide:check" className="size-4 text-primary" aria-hidden="true" />
          )}
          {title}
        </p>
        <span className="text-muted tabular-nums">
          {checked.toLocaleString()} / {total.toLocaleString()} blocks
        </span>
      </div>
      <progress
        aria-labelledby={progressId}
        className={
          complete
            ? 'sr-only'
            : 'block h-1.5 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-background [&::-webkit-progress-value]:bg-primary'
        }
        value={checked}
        max={total}
      />
      {!complete && (
        <p className="text-xs text-muted">
          {dayjs(job.targetDay).format('MMM D, YYYY')} → {dayjs(job.endDay).format('MMM D, YYYY')}
        </p>
      )}
    </div>
  )
}

type EarlierHistoryProps = {
  scope: ZcashHistoryScope
  status: ZcashHistoryStatus
  controls: ReturnType<typeof useZcashHistoryStatus>
  selectedKey: string | null
  setSelectedKey: (day: string | null) => void
  reviewFullResync: () => void
}

function EarlierHistory({
  scope,
  status,
  controls,
  selectedKey,
  setSelectedKey,
  reviewFullResync
}: EarlierHistoryProps) {
  const { startDay, endDay, minDay, job, compatible } = status
  const latestDay = startDay < endDay ? startDay : endDay
  const [browsedMonth, setBrowsedMonth] = useState<string | null>(null)
  const [calendarKey, setCalendarKey] = useState(0)
  const selectedDay = selectedKey ? dayjs(selectedKey) : null
  const selectedMonth = selectedKey?.slice(0, 7)
  const month = browsedMonth ?? selectedMonth ?? startDay.slice(0, 7)
  const needsSync = !compatible && status.compatibilityReason === 'needsSync'
  const running = job?.state === 'running'
  const paused = job?.state === 'paused'
  const incompatible = !compatible || job?.state === 'incompatible'
  const showCalendar = !incompatible && !running && !paused
  const { coverage, retryCoverage, retryingCoverage } = useZcashHistoryMonth(
    scope,
    showCalendar ? month : null,
    startDay
  )
  const selectionRequest = useZcashHistoryMonth(
    scope,
    showCalendar && selectedMonth && selectedMonth !== month ? selectedMonth : null,
    startDay
  )
  const selectedCoverage = selectedMonth === month ? coverage : selectionRequest.coverage
  const onMonthChange = useCallback(
    (date: dayjs.Dayjs) => setBrowsedMonth(date.format('YYYY-MM')),
    []
  )
  const { statusError, actionError, pending, run } = controls
  const canResume = paused && !incompatible && !statusError && !pending
  const canSelect = showCalendar && !statusError && !pending
  const first = dayjs(minDay)
  const previousYear = dayjs(startDay).subtract(1, 'year')
  const presetDay = previousYear.isBefore(first, 'day') ? first : previousYear

  function canScanDay(day: string) {
    return canSelect && day >= minDay && day <= latestDay
  }

  function getDayState(date: dayjs.Dayjs): CalendarDayState {
    const day = date.format('YYYY-MM-DD')
    if (coverage?.kind !== 'ready' || day.slice(0, 7) !== month) return 'disabled'
    if (coverage.scannedDays.has(day)) return 'scanned'
    return canScanDay(day) ? 'available' : 'disabled'
  }

  function selectOneYearEarlier() {
    setSelectedKey(presetDay.format('YYYY-MM-DD'))
    setBrowsedMonth(presetDay.format('YYYY-MM'))
    setCalendarKey(current => current + 1)
  }

  const alreadyScanned =
    selectedKey &&
    selectedCoverage?.kind === 'ready' &&
    selectedCoverage.scannedDays.has(selectedKey)
  const readyDay =
    selectedKey && canScanDay(selectedKey) && selectedCoverage?.kind === 'ready' && !alreadyScanned
      ? selectedKey
      : null

  return (
    <>
      <div className="min-h-0 space-y-2 overflow-y-auto overscroll-contain">
        {job && !showCalendar && <HistoryProgress job={job} />}
        {incompatible && !needsSync && (
          <InlineError message="Earlier history is unavailable for this account." />
        )}
        {showCalendar && (
          <div className="rounded-lg border border-border bg-card p-2">
            <DateCalendar
              key={calendarKey}
              compact
              value={selectedDay}
              initialMonth={dayjs(`${month}-01`)}
              minDate={first}
              maxDate={dayjs(dayjs.utc().format('YYYY-MM-DD'))}
              onChange={date => {
                if (getDayState(date) === 'available') setSelectedKey(date.format('YYYY-MM-DD'))
              }}
              getDayState={getDayState}
              onMonthChange={onMonthChange}
            />
            <div className="mt-1.5 flex min-h-7 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-border px-1 pt-1.5">
              {coverage?.kind === 'ready' ? (
                <span className="flex items-center gap-1.5 text-xs text-muted">
                  <span className="size-1 rounded-full bg-primary" aria-hidden="true" />
                  Scanned
                </span>
              ) : (
                <span role="status" className="text-xs text-muted">
                  {!coverage && 'Loading dates…'}
                </span>
              )}
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="-mr-1 text-primary"
                disabled={!canScanDay(presetDay.format('YYYY-MM-DD'))}
                onClick={selectOneYearEarlier}
              >
                <Icon icon="lucide:calendar" className="size-3.5" aria-hidden="true" />
                Start from {presetDay.format('MMM D, YYYY')}
              </Button>
            </div>
          </div>
        )}
        {coverage?.kind === 'error' || coverage?.kind === 'busy' ? (
          <InlineError
            message={
              coverage.kind === 'busy'
                ? 'Finish the current Zcash sync, then retry.'
                : 'Unable to load month coverage.'
            }
            tone={coverage.kind === 'busy' ? 'muted' : 'error'}
            onRetry={retryCoverage}
            retrying={retryingCoverage}
          />
        ) : null}
        {(selectionRequest.coverage?.kind === 'error' ||
          selectionRequest.coverage?.kind === 'busy') && (
          <InlineError
            message={
              selectionRequest.coverage.kind === 'busy'
                ? 'Finish the current Zcash sync to check the selected date.'
                : 'Unable to check the selected date.'
            }
            tone={selectionRequest.coverage.kind === 'busy' ? 'muted' : 'error'}
            onRetry={selectionRequest.retryCoverage}
            retrying={selectionRequest.retryingCoverage}
          />
        )}
        {alreadyScanned && canSelect && selectedKey && canScanDay(selectedKey) && (
          <InlineError message="This day has already been scanned." tone="muted" />
        )}
        {actionError && <InlineError message={actionError} />}
      </div>
      {showCalendar && (
        <div className="shrink-0" aria-live="polite">
          {selectedDay && selectedKey && selectedKey <= latestDay ? (
            <p className="flex flex-wrap justify-between gap-x-2 gap-y-1 text-xs text-muted">
              <span>Scan range</span>
              <span className="text-foreground">
                {selectedDay.format('MMM D, YYYY')} → {dayjs(endDay).format('MMM D, YYYY')}
              </span>
            </p>
          ) : job?.state === 'complete' ? (
            <HistoryProgress job={job} />
          ) : (
            <p className="flex flex-wrap justify-between gap-x-2 gap-y-1 text-xs text-muted">
              <span>Current sync start</span>
              <span className="text-foreground">{dayjs(startDay).format('MMM D, YYYY')}</span>
            </p>
          )}
        </div>
      )}
      {needsSync ? null : incompatible ? (
        <Button type="button" className="w-full shrink-0" onClick={reviewFullResync}>
          Review full resync
        </Button>
      ) : (
        <Button
          type="button"
          className="w-full shrink-0"
          isLoading={pending !== null}
          disabled={paused ? !canResume : !readyDay}
          onClick={async () => {
            if (canResume) await run({ kind: 'resume' })
            else if (readyDay && (await run({ kind: 'start', day: readyDay }))) {
              setSelectedKey(null)
              setBrowsedMonth(null)
            }
          }}
        >
          {paused ? 'Resume scan' : running ? 'Scanning…' : 'Scan earlier history'}
        </Button>
      )}
    </>
  )
}

export function ZcashSyncSettings({
  walletId,
  accountId,
  network,
  isActive,
  birthdayHeight,
  initialHistoryDay,
  onHistoryDayChange,
  close,
  onResynced
}: Props) {
  const [operation, setOperation] = useState('history')
  const [historyDay, setHistoryDay] = useState(initialHistoryDay)
  const scope = { walletId, accountId, network, isActive }
  const controls = useZcashHistoryStatus(scope)
  const { status, statusError, pending, retryStatus, retryingStatus } = controls
  const scanning = pending !== null || status?.job?.state === 'running'
  const waitingForSync = statusError === 'busy' || status?.compatibilityReason === 'needsSync'

  return (
    <Tabs
      value={scanning ? 'history' : operation}
      onValueChange={setOperation}
      className="min-h-0 gap-3"
    >
      <TabsList aria-label="Sync operation" className="w-full shrink-0 bg-card">
        <TabsTrigger value="history" className="text-xs">
          Earlier history
        </TabsTrigger>
        <TabsTrigger value="resync" className="text-xs" disabled={scanning}>
          Full resync
        </TabsTrigger>
      </TabsList>
      <TabsContent value="history" className="flex min-h-0 flex-col gap-3">
        {(statusError || waitingForSync) && (
          <InlineError
            message={
              waitingForSync
                ? 'Finish the current Zcash sync, then retry.'
                : 'Unable to load Zcash sync status.'
            }
            tone={waitingForSync ? 'muted' : 'error'}
            onRetry={retryStatus}
            retrying={retryingStatus}
          />
        )}
        {status ? (
          <EarlierHistory
            scope={scope}
            status={status}
            controls={controls}
            selectedKey={historyDay}
            setSelectedKey={day => {
              setHistoryDay(day)
              onHistoryDayChange(day)
            }}
            reviewFullResync={() => setOperation('resync')}
          />
        ) : (
          !statusError && (
            <div aria-label="Loading Zcash history" role="status">
              <Skeleton className="h-52 w-full" />
            </div>
          )
        )}
      </TabsContent>
      <TabsContent value="resync" className="min-h-0 overflow-y-auto overscroll-contain">
        <ResyncZcashContent
          {...scope}
          birthdayHeight={birthdayHeight}
          close={close}
          onResynced={onResynced}
        />
      </TabsContent>
    </Tabs>
  )
}
