/**
 * The quantum tracker's list of every chain, with a search and filters: its size, where its
 * accounts stand, what happens to an address and the next step. A row opens the chain's panel.
 */
import { useState } from 'react'
import { Bars, ChainName, Chevron } from './PqMarks'
import { formatDayFirst, formatSize } from './privacy/format'
import {
  MARKET_GROUPS,
  PQ_MARKET,
  isNoirChain,
  listStep,
  type MarketChain
} from './privacy/pq-market'
import { PQ_CHAINS } from './privacy/pq-notes'
import { ADDRESS_LABELS, STATUS_LABELS, chainGroup, type PqStatus } from './privacy/pq-status'
import { PQ_VALUES, PQ_VALUES_ON } from './privacy/pq-values'

const EXTERNAL = { target: '_blank', rel: 'noopener noreferrer' } as const

export type ListFilter = PqStatus | 'all' | 'noir'

function Row({
  chain,
  now,
  onOpen
}: {
  chain: MarketChain
  now: number
  onOpen: (id: string) => void
}) {
  const soon = isNoirChain(chain) && chainGroup(chain.id) === 'soon'
  const step = listStep(chain, now)
  return (
    <li>
      <button type="button" className="pq-arow" onClick={() => onOpen(chain.id)}>
        <span className="pq-arow-name">
          <ChainName chain={chain} />
          {isNoirChain(chain) ? (
            <em className={`pq-tag${soon ? ' is-soon' : ''}`}>
              {soon ? 'Coming in Noir' : 'In Noir'}
            </em>
          ) : null}
        </span>
        <span className="pq-arow-size">
          <span className="sr-only">Size </span>
          {formatSize(PQ_VALUES[chain.id] ?? 0)}
        </span>
        <span className={`pq-arow-st is-${chain.status}`}>
          <Bars status={chain.status} />
          {STATUS_LABELS[chain.status]}
        </span>
        <span className={`pq-arow-addr is-${chain.address}`}>
          <span className="pq-arow-k">Your address: </span>
          {ADDRESS_LABELS[chain.address]}
        </span>
        <span className="pq-arow-next">
          <span className="sr-only">Next step: </span>
          {step ? (
            <>
              <b>{step.title}</b> <small>{step.when}</small>
            </>
          ) : (
            <small>None announced</small>
          )}
        </span>
        <Chevron />
      </button>
    </li>
  )
}

export function PqList({
  filter,
  now,
  onFilter,
  onOpen
}: {
  filter: ListFilter
  now: number
  onFilter: (filter: ListFilter) => void
  onOpen: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const wanted = query.trim().toLowerCase()
  const filters: readonly (readonly [ListFilter, string])[] = [
    ['all', `All ${PQ_MARKET.length}`],
    ['noir', `Noir · ${PQ_CHAINS.length}`],
    ...MARKET_GROUPS.map(
      ({ status, chains }) => [status, `${STATUS_LABELS[status]} · ${chains.length}`] as const
    )
  ]
  const rows = PQ_MARKET.filter(
    chain =>
      (filter === 'all' || (filter === 'noir' ? isNoirChain(chain) : chain.status === filter)) &&
      `${chain.name} ${chain.symbol}`.toLowerCase().includes(wanted)
  )
  return (
    <div className="pq-card">
      <div className="pq-all-tools">
        <input
          type="search"
          value={query}
          placeholder="Search by name or ticker"
          aria-label="Search chains"
          onChange={event => setQuery(event.target.value)}
        />
        <span className="pq-fine" role="status">
          {rows.length} {rows.length === 1 ? 'chain' : 'chains'}
        </span>
      </div>
      <div className="pq-pills" role="group" aria-label="Filter the list">
        {filters.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => onFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>
      {rows.length > 0 ? (
        <div>
          <div className="pq-ahead" aria-hidden="true">
            <span>Chain</span>
            <span>Size</span>
            <span>Quantum-safe accounts</span>
            <span>Your address</span>
            <span>Next step</span>
          </div>
          <ul className="pq-rows">
            {rows.map(chain => (
              <Row key={chain.id} chain={chain} now={now} onOpen={onOpen} />
            ))}
          </ul>
        </div>
      ) : (
        <p className="pq-fine">No chain matches. Try another name.</p>
      )}
      <p className="pq-fine">
        Size on {formatDayFirst(PQ_VALUES_ON)}: the market value of the chain’s native token, from{' '}
        <a href="https://www.coingecko.com" {...EXTERNAL}>
          CoinGecko
        </a>
        , or the value held on a chain without one, from{' '}
        <a href="https://defillama.com" {...EXTERNAL}>
          DefiLlama
        </a>
        . Your address: whether it stays the same once you take a quantum-safe key, by each
        project’s own plan.
      </p>
    </div>
  )
}
