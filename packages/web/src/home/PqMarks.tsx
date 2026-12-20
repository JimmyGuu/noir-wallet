/** Small marks the quantum tracker and its chain panel share */
import { Coin } from './PqLogos'
import { formatDayFirst } from './privacy/format'
import { SHIELDED_ZEC_STATUS, checkedOn, type PqChain } from './privacy/pq-notes'
import { PQ_STEPS, STATUS_LABELS, statusStep, type PqStatus } from './privacy/pq-status'

/** Four steps, filled up to the status; the words beside it say the same */
export function Bars({ status }: { status: PqStatus }) {
  return (
    <span className={`pq-bars is-${status}`} aria-hidden="true">
      {PQ_STEPS.map((step, index) => (
        <i key={step} className={index < statusStep(status) ? 'on' : undefined} />
      ))}
    </span>
  )
}

export function Pill({ status }: { status: PqStatus }) {
  return <span className={`pq-pill is-${status}`}>{STATUS_LABELS[status]}</span>
}

/** Zcash signs its two kinds of ZEC differently, so each gets its own status */
export function ZecSplit({ chain }: { chain: PqChain }) {
  const rows = [
    ['Transparent ZEC', chain.status],
    ['Shielded ZEC', SHIELDED_ZEC_STATUS]
  ] as const
  return (
    <ul className="pq-split">
      {rows.map(([name, status]) => (
        <li key={name} className={`is-${status}`}>
          <span>{name}</span>
          <em>{STATUS_LABELS[status]}</em>
          <Bars status={status} />
        </li>
      ))}
    </ul>
  )
}

/** When a chain was last checked, or that it has been too long */
export function Checked({ id, now }: { id: string; now: number }) {
  const { day, late } = checkedOn(id, now)
  return (
    <span className={`pq-checked${late ? ' is-late' : ''}`}>
      {late ? 'May be out of date. Last checked' : 'Checked'} {formatDayFirst(day)}
    </span>
  )
}

/** The chain's mark, name and ticker */
export function ChainName({ chain }: { chain: Pick<PqChain, 'id' | 'name' | 'symbol'> }) {
  return (
    <span className="pq-name">
      <Coin id={chain.id} />
      <span>
        {chain.name} <small>{chain.symbol}</small>
      </span>
    </span>
  )
}

export function Chevron() {
  return (
    <svg className="pq-chev" viewBox="0 0 24 24" aria-hidden="true">
      <path d="m9 5.5 6.5 6.5L9 18.5" />
    </svg>
  )
}
