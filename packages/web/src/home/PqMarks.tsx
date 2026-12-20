/** Small marks the quantum tracker and its chain panel share */
import { PQ_STEPS, STATUS_LABELS, chainName, statusStep, type PqStatus } from './privacy/pq-status'
import { Coin } from './PqLogos'
import type { PqChain } from './privacy/types'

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

/** The chain's mark, name and ticker */
export function ChainName({ chain }: { chain: PqChain }) {
  return (
    <span className="pq-name">
      <Coin chain={chain} />
      <span>
        {chainName(chain)} <small>{chain.symbol}</small>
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
