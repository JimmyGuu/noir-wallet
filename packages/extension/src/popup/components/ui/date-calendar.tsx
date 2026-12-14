import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Icon } from '@iconify/react'
import dayjs from '@/lib/dayjs'
import { cn } from '@/lib/utils'
import { Button } from './button'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const YEARS_PER_PAGE = 12

export type CalendarDayState = 'available' | 'scanned' | 'disabled'

export interface DateCalendarProps {
  value: dayjs.Dayjs | null
  onChange: (value: dayjs.Dayjs) => void
  minDate?: dayjs.Dayjs
  maxDate?: dayjs.Dayjs
  initialMonth?: dayjs.Dayjs
  compact?: boolean
  getDayState?: (date: dayjs.Dayjs) => CalendarDayState
  onMonthChange?: (month: dayjs.Dayjs) => void
}

const VIEWS = {
  days: { unit: 'day', period: 'month', pageSize: 1, columns: 7, rows: 6 },
  months: { unit: 'month', period: 'year', pageSize: 1, columns: 3, rows: 4 },
  years: { unit: 'year', period: 'year', pageSize: YEARS_PER_PAGE, columns: 3, rows: 4 }
} satisfies Record<
  string,
  {
    unit: dayjs.ManipulateType
    period: dayjs.ManipulateType
    pageSize: number
    columns: number
    rows: number
  }
>

type CalendarView = keyof typeof VIEWS

function clampDay(
  date: dayjs.Dayjs,
  { minDate, maxDate }: Pick<DateCalendarProps, 'minDate' | 'maxDate'>
) {
  if (minDate && date.isBefore(minDate, 'day')) return minDate.startOf('day')
  if (maxDate && date.isAfter(maxDate, 'day')) return maxDate.startOf('day')
  return date.startOf('day')
}

export function DateCalendar({
  value,
  onChange,
  minDate,
  maxDate,
  initialMonth,
  compact = false,
  getDayState,
  onMonthChange
}: DateCalendarProps) {
  const bounds = { minDate, maxDate }
  const today = dayjs()
  const valueKey = value?.format('YYYY-MM-DD') ?? null
  const [observedValue, setObservedValue] = useState(valueKey)
  const [view, setView] = useState<CalendarView>('days')
  const [cursor, setCursor] = useState(() =>
    clampDay(value ?? initialMonth?.startOf('month') ?? today, bounds)
  )
  const gridTitleId = useId()
  const activeCell = useRef<HTMLButtonElement>(null)
  const gridHasFocus = useRef(false)
  const focusGrid = useRef(false)

  if (observedValue !== valueKey) {
    setObservedValue(valueKey)
    if (value) {
      setCursor(clampDay(value, bounds))
      setView('days')
    }
  }

  const activeDay = clampDay(cursor, bounds)
  const month = activeDay.startOf('month')
  const monthStart = month.valueOf()
  const notifiedMonth = useRef(monthStart)
  useEffect(() => {
    if (view !== 'days' || notifiedMonth.current === monthStart) return
    notifiedMonth.current = monthStart
    onMonthChange?.(dayjs(monthStart))
  }, [monthStart, onMonthChange, view])

  const activeKey = activeDay.format('YYYY-MM-DD')
  useLayoutEffect(() => {
    if (focusGrid.current || gridHasFocus.current) activeCell.current?.focus()
    focusGrid.current = false
  }, [activeKey, view])

  const { unit, period, pageSize, columns, rows } = VIEWS[view]
  const pageYear = Math.floor(activeDay.year() / YEARS_PER_PAGE) * YEARS_PER_PAGE
  const gridStart =
    view === 'days'
      ? month.subtract(month.day(), 'day')
      : activeDay.startOf('year').year(view === 'years' ? pageYear : activeDay.year())
  const heading =
    view === 'days'
      ? month.format('MMMM YYYY')
      : view === 'months'
        ? month.format('YYYY')
        : `${pageYear}–${pageYear + YEARS_PER_PAGE - 1}`

  function inBounds(start: dayjs.Dayjs, end: dayjs.Dayjs) {
    return (
      (!minDate || !end.isBefore(minDate, 'day')) && (!maxDate || !start.isAfter(maxDate, 'day'))
    )
  }

  function navigate(direction: -1 | 1) {
    const date = activeDay.add(direction * pageSize, period)
    const start =
      view === 'years' ? gridStart.add(direction * pageSize, period) : date.startOf(period)
    return {
      date,
      enabled: inBounds(start, start.add(pageSize - 1, period).endOf(period))
    }
  }

  function showGrid(nextView: CalendarView, date = activeDay) {
    const nextDay = clampDay(date, bounds)
    if (nextView === view && nextDay.isSame(activeDay, 'day')) return
    focusGrid.current = true
    setCursor(nextDay)
    setView(nextView)
  }

  function selectCell(date: dayjs.Dayjs) {
    if (view === 'years') {
      showGrid('months', activeDay.year(date.year()))
    } else if (view === 'months') {
      showGrid('days', activeDay.month(date.month()))
    } else {
      const selected = date.startOf('day')
      showGrid('days', selected)
      onChange(selected)
    }
  }

  function handleKeys(event: KeyboardEvent<HTMLButtonElement>, date: dayjs.Dayjs, column: number) {
    const { key, shiftKey } = event
    const anchor = activeDay.isSame(date, unit) ? activeDay : date
    switch (key) {
      case 'ArrowLeft':
      case 'ArrowRight':
      case 'ArrowUp':
      case 'ArrowDown':
      case 'Home':
      case 'End': {
        const offset = {
          ArrowLeft: -1,
          ArrowRight: 1,
          ArrowUp: -columns,
          ArrowDown: columns,
          Home: -column,
          End: columns - 1 - column
        }[key]
        showGrid(view, anchor.add(offset, unit))
        break
      }
      case 'PageUp':
      case 'PageDown': {
        const direction = key === 'PageUp' ? -1 : 1
        showGrid(
          view,
          anchor.add(direction * pageSize, shiftKey && view === 'days' ? 'year' : period)
        )
        break
      }
      default:
        return
    }
    event.preventDefault()
  }

  const previous = navigate(-1)
  const next = navigate(1)
  const periodLabel = view === 'days' ? 'month' : view === 'months' ? 'year' : 'year range'

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Previous ${periodLabel}`}
          aria-disabled={!previous.enabled}
          className="aria-disabled:cursor-default aria-disabled:opacity-50"
          onClick={() => previous.enabled && setCursor(clampDay(previous.date, bounds))}
        >
          <Icon icon="lucide:chevron-left" width={16} height={16} aria-hidden="true" />
        </Button>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Choose month, ${month.format('MMMM')}`}
            aria-pressed={view === 'months'}
            onClick={() => showGrid(view === 'months' ? 'days' : 'months')}
          >
            {month.format('MMMM')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Choose year, ${month.format('YYYY')}`}
            aria-pressed={view === 'years'}
            onClick={() => showGrid(view === 'years' ? 'days' : 'years')}
          >
            {month.format('YYYY')}
          </Button>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Next ${periodLabel}`}
          aria-disabled={!next.enabled}
          className="aria-disabled:cursor-default aria-disabled:opacity-50"
          onClick={() => next.enabled && setCursor(clampDay(next.date, bounds))}
        >
          <Icon icon="lucide:chevron-right" width={16} height={16} aria-hidden="true" />
        </Button>
      </div>
      <span id={gridTitleId} className="sr-only" aria-live="polite">
        {heading}
      </span>
      <div
        role="grid"
        aria-labelledby={gridTitleId}
        className={compact ? undefined : 'space-y-0.5'}
        onFocus={() => {
          gridHasFocus.current = true
        }}
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) gridHasFocus.current = false
        }}
        onKeyDown={event => {
          if (event.key === 'Escape' && view !== 'days') {
            event.preventDefault()
            event.stopPropagation()
            showGrid('days')
          }
        }}
      >
        {view === 'days' && (
          <div role="row" className="grid grid-cols-7">
            {WEEKDAYS.map(day => (
              <span
                key={day}
                role="columnheader"
                aria-label={day}
                className="py-1 text-center text-[11px] text-muted"
              >
                {day.slice(0, 2)}
              </span>
            ))}
          </div>
        )}
        {Array.from({ length: rows }, (_, row) => (
          <div
            key={`${view}-${row}`}
            role="row"
            className={cn('grid', view === 'days' ? 'grid-cols-7' : 'grid-cols-3 gap-1')}
          >
            {Array.from({ length: columns }, (_, column) => {
              const date = gridStart.add(row * columns + column, unit)
              const inRange = inBounds(date.startOf(unit), date.endOf(unit))
              const dayState =
                view === 'days' && inRange ? (getDayState?.(date) ?? 'available') : 'available'
              const disabled = !inRange || dayState === 'disabled'
              const scanned = dayState === 'scanned'
              const selectable = !disabled && !scanned
              const selected = value?.isSame(date, unit) ?? false
              const active = activeDay.isSame(date, unit)
              const outsideMonth = view === 'days' && !date.isSame(month, 'month')
              const label = date.format(
                view === 'days' ? 'MMMM D, YYYY' : view === 'months' ? 'MMMM YYYY' : 'YYYY'
              )

              return (
                <div
                  key={date.format('YYYY-MM-DD')}
                  role="gridcell"
                  aria-selected={selected}
                  className="flex justify-center"
                >
                  <button
                    ref={active ? activeCell : undefined}
                    type="button"
                    tabIndex={active ? 0 : -1}
                    aria-label={scanned ? `${label}, scanned` : label}
                    aria-current={view === 'days' && date.isSame(today, 'day') ? 'date' : undefined}
                    aria-disabled={!selectable || undefined}
                    onKeyDown={event => handleKeys(event, date, column)}
                    onClick={() => selectable && selectCell(date)}
                    className={cn(
                      'relative rounded-md text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                      compact ? 'h-7' : 'h-8',
                      view === 'days' ? 'w-8 max-w-full' : 'w-full',
                      selectable ? 'cursor-pointer' : 'cursor-not-allowed',
                      disabled && 'opacity-40',
                      selectable && !selected && 'hover:bg-accent',
                      (outsideMonth || scanned) && !selected && 'text-muted',
                      selected &&
                        'bg-primary font-semibold text-primary-foreground focus-visible:ring-primary-foreground'
                    )}
                  >
                    {view === 'days'
                      ? date.date()
                      : date.format(view === 'months' ? 'MMM' : 'YYYY')}
                    {scanned && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          'absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full',
                          selected ? 'bg-current' : 'bg-primary'
                        )}
                      />
                    )}
                  </button>
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
