/**
 * The quantum tracker, /BN254Monitor's post-quantum tab (?view=pq): whether each chain can protect
 * coins from a quantum computer today, what Noir does about it on its own chains, and what to do.
 * The figures and the board cover the whole market; the cards cover Noir. A chain opens in a side
 * panel (PqChainPanel.tsx) with its own address, ?view=pq#chain-zcash.
 *
 * Where each chain stands is ours, checked by hand against its own sources
 * (privacy/pq-notes.ts, privacy/pq-others.ts). Whether Quantum-Safe ZEC is on in Noir is live, with the rest of the
 * market document.
 */
import './pq-readiness.css'
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { PqChainPanel, type PanelChain } from './PqChainPanel'
import { Coin } from './PqLogos'
import { Bars, ChainName, Chevron, Pill, ZecSplit, Checked } from './PqMarks'
import { formatDayFirst } from './privacy/format'
import { quantumSafeZec, type QuantumSafeZec } from './privacy/pq'
import {
  MARKET_GROUPS,
  PQ_MARKET,
  SAFE_BY_DEFAULT,
  countOf,
  isNoirChain,
  type MarketChain
} from './privacy/pq-market'
import {
  NOIR_PQ,
  PQ_CHAINS,
  PQ_CHECKED,
  PQ_UPCOMING,
  SOON_PQ,
  SWAP_PQ,
  isAhead,
  type PqChain
} from './privacy/pq-notes'
import {
  PQ_STEPS,
  STATUS_HINTS,
  STATUS_LABELS,
  chainFromHash,
  chainGroup,
  chainHash,
  type PqStatus
} from './privacy/pq-status'
import type { MarketDocument } from './privacy/types'
import { docsUrlFor, walletLinkProps } from './walletStore'

const EXTERNAL = { target: '_blank', rel: 'noopener noreferrer' } as const
const GOOGLE_ESTIMATE =
  'https://research.google/blog/safeguarding-cryptocurrency-by-disclosing-quantum-vulnerabilities-responsibly/'
const DOCS_FAQ = `${docsUrlFor(typeof window === 'undefined' ? '' : window.location.hostname)}faq/`

/** The networks the wallet lists from the start; the card at the top links to the rest */
const BUILT_IN = NOIR_PQ.filter(chain => !SWAP_PQ.includes(chain))

type OpenChain = (id: string) => void

function heroStatus(chain: PqChain, zec: QuantumSafeZec, now: number): string {
  if (chain.id === 'zcash')
    return zec === 'live' ? 'Transparent ZEC only' : 'Rolling out · transparent only'
  const label = STATUS_LABELS[chain.status]
  const { hint } = chain
  if (!hint || !isAhead(hint, now)) return label
  return hint.text.startsWith('on ') ? `${label} ${hint.text}` : `${label} · ${hint.text}`
}

function HeroRow({ chain, text, onOpen }: { chain: PqChain; text: string; onOpen: OpenChain }) {
  const { status } = chain
  return (
    <li>
      <button type="button" className="pq-hrow" onClick={() => onOpen(chain.id)}>
        <ChainName chain={chain} />
        <span className={`pq-hrow-st is-${status}`}>
          {text}
          <Bars status={status} />
        </span>
      </button>
    </li>
  )
}

function ChainCard({
  chain,
  zec,
  now,
  onOpen
}: {
  chain: PqChain
  zec: QuantumSafeZec
  now: number
  onOpen: OpenChain
}) {
  const { status } = chain
  const soon = chainGroup(chain.id) === 'soon'
  const live = chain.id === 'zcash' && zec === 'live'
  return (
    <article className={`pq-card pq-ccard${live ? ' is-live' : ''}${soon ? ' is-soon' : ''}`}>
      <h3>
        <ChainName chain={chain} />
        <Pill status={status} />
      </h3>
      {chain.id === 'zcash' ? <ZecSplit chain={chain} /> : <Bars status={status} />}
      <p className="pq-ccard-noir">
        <b>
          {soon
            ? 'Coming in Noir.'
            : live
              ? 'In Noir 2.2.1 and later.'
              : chain.id === 'zcash'
                ? 'Rolling out in Noir.'
                : 'In Noir.'}
        </b>{' '}
        {chain.noir}
      </p>
      <p>
        <b>Today:</b> {chain.today}
      </p>
      <p>
        <b>Next:</b> {chain.next}
      </p>
      {chain.id === 'zcash' ? (
        <p className="pq-fine">Bonsai’s outside security audit is still in progress.</p>
      ) : null}
      <div className="pq-ccard-foot">
        <button type="button" className="pq-link" onClick={() => onOpen(chain.id)}>
          {chain.id === 'zcash' ? 'Steps and full progress →' : 'See full progress →'}
        </button>
        <Checked id={chain.id} now={now} />
      </div>
    </article>
  )
}

/** What Noir itself has done and does next, above its chains' cards */
function NoirWork({ zec, onOpen }: { zec: QuantumSafeZec; onOpen: OpenChain }) {
  return (
    <ul className="pq-work">
      <li className="is-available">
        <h3>{zec === 'live' ? 'Live in Noir' : 'Rolling out in Noir'}</h3>
        <p>
          Quantum-safe signing for transparent ZEC. Noir 2.2.1 was ready on 15 Dec, two days before
          Zcash’s upgrade.
        </p>
        <button type="button" className="pq-link" onClick={() => onOpen('zcash')}>
          See the steps →
        </button>
      </li>
      <li className="is-testing">
        <h3>Next in Noir</h3>
        <p>
          Quantum-safe Ethereum accounts, when the Hegotá upgrade goes live. The Ethereum
          Foundation’s target is Q1 2027.
        </p>
        <button type="button" className="pq-link" onClick={() => onOpen('ethereum')}>
          Ethereum’s progress →
        </button>
      </li>
      <li>
        <h3>On every Noir chain</h3>
        <p>
          We check all {PQ_CHAINS.length} against the projects’ own sources, date each check and
          link the user guide for the {NOIR_PQ.length} you can use today.
        </p>
      </li>
    </ul>
  )
}

type CardScope = 'all' | 'noir' | 'soon'

function ChainCards({
  zec,
  now,
  scope,
  onScope,
  onOpen
}: {
  zec: QuantumSafeZec
  now: number
  scope: CardScope
  onScope: (scope: CardScope) => void
  onOpen: OpenChain
}) {
  const scopes: readonly (readonly [CardScope, string, readonly PqChain[]])[] = [
    ['all', `All ${PQ_CHAINS.length}`, PQ_CHAINS],
    ['noir', `In Noir now · ${NOIR_PQ.length}`, NOIR_PQ],
    ['soon', `Coming in Noir · ${SOON_PQ.length}`, SOON_PQ]
  ]
  const shown = scopes.find(([key]) => key === scope)?.[2] ?? []
  return (
    <section className="pq-sec" aria-labelledby="pq-chains">
      <div className="pq-sec-head">
        <div>
          <h2 id="pq-chains">What Noir does, chain by chain</h2>
          <p className="pq-sub">
            What you can do in Noir on each chain, where the chain stands and what comes next.
          </p>
        </div>
        <div className="pq-pills" role="group" aria-label="Show chains">
          {scopes.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={scope === key}
              onClick={() => onScope(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <NoirWork zec={zec} onOpen={onOpen} />
      <div className="pq-cards">
        {shown.map(chain => (
          <ChainCard key={chain.id} chain={chain} zec={zec} now={now} onOpen={onOpen} />
        ))}
      </div>
    </section>
  )
}

/** Chips a column of the board shows before "+N more" */
const CHIPS = 12

type ListFilter = PqStatus | 'all' | 'noir'

function Board({
  onFilter,
  onOpen
}: {
  onFilter: (filter: ListFilter) => void
  onOpen: OpenChain
}) {
  const groups = MARKET_GROUPS.filter(group => group.chains.length > 0)
  return (
    <>
      <div className="pq-stack">
        {groups.map(({ status, chains }) => (
          <button
            key={status}
            type="button"
            className={`is-${status}`}
            style={{ flexGrow: chains.length }}
            aria-label={`List the ${chains.length} chains at ${STATUS_LABELS[status]}`}
            onClick={() => onFilter(status)}
          />
        ))}
      </div>
      <div className="pq-board">
        {groups.map(({ status, chains }) => (
          <div key={status} className={`pq-card pq-col is-${status}`}>
            <h3>
              {STATUS_LABELS[status]} <span>{chains.length}</span>
            </h3>
            <ul className="pq-chips">
              {chains.slice(0, CHIPS).map(chain => (
                <li key={chain.id}>
                  <button
                    type="button"
                    className={`pq-chip${isNoirChain(chain) ? ' is-noir' : ''}`}
                    onClick={() => onOpen(chain.id)}
                  >
                    {chain.name}
                  </button>
                </li>
              ))}
            </ul>
            {chains.length > CHIPS ? (
              <button type="button" className="pq-link" onClick={() => onFilter(status)}>
                +{chains.length - CHIPS} more
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </>
  )
}

function inNoir(chain: MarketChain): string {
  if (!isNoirChain(chain)) return ''
  return chainGroup(chain.id) === 'soon' ? 'Coming in Noir' : 'In Noir'
}

function FullList({
  filter,
  onFilter,
  onOpen
}: {
  filter: ListFilter
  onFilter: (filter: ListFilter) => void
  onOpen: OpenChain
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
      <ul className="pq-rows">
        {rows.map(chain => (
          <li key={chain.id}>
            <button type="button" className="pq-arow" onClick={() => onOpen(chain.id)}>
              <ChainName chain={chain} />
              <span className="pq-arow-in">{inNoir(chain)}</span>
              <span className={`pq-arow-st is-${chain.status}`}>
                {STATUS_LABELS[chain.status]}
                <Bars status={chain.status} />
              </span>
              <Chevron />
            </button>
          </li>
        ))}
      </ul>
      {rows.length === 0 ? <p className="pq-fine">No chain matches. Try another name.</p> : null}
    </div>
  )
}

function Market({ onOpen }: { onOpen: OpenChain }) {
  const [filter, setFilter] = useState<ListFilter | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  // Counts up on each request, so that asking for the same filter scrolls again
  const [asked, setAsked] = useState(0)
  useEffect(() => {
    if (asked > 0) listRef.current?.scrollIntoView({ block: 'start' })
  }, [asked])
  const showList = (next: ListFilter) => {
    setFilter(next)
    setAsked(count => count + 1)
  }
  return (
    <section className="pq-sec" aria-labelledby="pq-market">
      <div className="pq-sec-head">
        <div>
          <h2 id="pq-market">The whole market at a glance</h2>
          <p className="pq-sub">
            {PQ_MARKET.length} chains, sorted by one question: can you move your coins to a
            quantum-safe key on the live network? Chains outlined in green are in Noir or coming to
            it. Select any chain.
          </p>
        </div>
      </div>
      <Board onFilter={showList} onOpen={onOpen} />
      <div ref={listRef} id="pq-list" className="pq-list" hidden={filter === null}>
        {filter === null ? null : <FullList filter={filter} onFilter={setFilter} onOpen={onOpen} />}
      </div>
      <button
        type="button"
        className="pq-btn is-ghost pq-showall"
        aria-expanded={filter !== null}
        aria-controls="pq-list"
        onClick={() => (filter === null ? showList('all') : setFilter(null))}
      >
        {filter === null ? `Search all ${PQ_MARKET.length} chains` : 'Hide the full list'}
      </button>
    </section>
  )
}

function Tips({ zec, onOpen }: { zec: QuantumSafeZec; onOpen: OpenChain }) {
  return (
    <section className="pq-sec" aria-labelledby="pq-todo">
      <h2 id="pq-todo">What you can do today</h2>
      <ol className="pq-tips">
        <li className="pq-card">
          <span className="pq-tip-num">01</span>
          <h3>Hold transparent ZEC? Move it.</h3>
          <p>
            In Noir 2.2.1 or later, move it to a Quantum-Safe address
            {zec === 'live' ? '' : ' once it is switched on for your install'}. Shielded ZEC can
            move too, but it stops being private. If privacy matters more to you, leave it shielded.
          </p>
          <button type="button" className="pq-link" onClick={() => onOpen('zcash')}>
            See the steps →
          </button>
        </li>
        <li className="pq-card">
          <span className="pq-tip-num">02</span>
          <h3>Don’t reuse Bitcoin addresses.</h3>
          <p>
            On most Bitcoin address types, your public key stays hidden until you spend. A fresh
            address each time keeps it that way.
          </p>
          <button type="button" className="pq-link" onClick={() => onOpen('bitcoin')}>
            Bitcoin’s progress →
          </button>
        </li>
        <li className="pq-card">
          <span className="pq-tip-num">03</span>
          <h3>Ignore “quantum upgrade” offers.</h3>
          <p>
            A real upgrade never asks for your recovery phrase or for you to send coins to someone.
            It arrives in your wallet app.
          </p>
          <a className="pq-link" href={DOCS_FAQ} {...EXTERNAL}>
            Wallet safety FAQ →
          </a>
        </li>
        <li className="pq-card">
          <span className="pq-tip-num">04</span>
          <h3>Keep Noir updated.</h3>
          <p>
            When a chain turns on quantum-safe accounts, Noir adds it in an update. This page lists
            the dates to watch.
          </p>
          <a className="pq-link" href="/changelog">
            Release notes →
          </a>
        </li>
      </ol>
    </section>
  )
}

function Upcoming({ now, onOpen }: { now: number; onOpen: OpenChain }) {
  const items = PQ_UPCOMING.filter(item => isAhead(item, now))
  if (items.length === 0) return null
  return (
    <section className="pq-sec" aria-labelledby="pq-upcoming">
      <h2 id="pq-upcoming">Coming up</h2>
      <p className="pq-sub">Dates are each team’s own targets and can slip.</p>
      <div className="pq-card pq-upcoming">
        <ul>
          {items.map((item, index) => (
            <li key={item.chain + item.when}>
              <button type="button" className="pq-urow" onClick={() => onOpen(item.chain)}>
                <time className={index === 0 ? 'is-first' : undefined}>{item.when}</time>
                <span>
                  <b>{PQ_CHAINS.find(chain => chain.id === item.chain)?.name}</b> · {item.text}
                </span>
                <Chevron />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** A link to the page's other tab: a plain click switches without loading the page again */
function Bn254Link({ onShow, children }: { onShow: () => void; children: string }) {
  return (
    <a
      href="/BN254Monitor"
      onClick={(event: MouseEvent) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        onShow()
      }}
    >
      {children}
    </a>
  )
}

function Why({ onShowBn254 }: { onShowBn254: () => void }) {
  return (
    <section className="pq-sec pq-why">
      <div className="pq-card">
        <h2>Why so many chains moved in December</h2>
        <p className="pq-sub">Three weeks that changed the timeline.</p>
        <ol className="pq-dates">
          <li>
            <time>2 Dec</time>
            <span>
              The US National Security Agency tells operators of national security systems to speed
              up the move to post-quantum cryptography.
            </span>
          </li>
          <li>
            <time>3 Dec</time>
            <span>
              Bitcoin developers, BNB Chain, Solana and Polygon publish quantum plans the same day.
            </span>
          </li>
          <li>
            <time>6 Dec</time>
            <span>
              The Ethereum Foundation warns that BN254, a curve some privacy apps use, is weak even
              without quantum. <Bn254Link onShow={onShowBn254}>See the BN254 alert</Bn254Link>
            </span>
          </li>
          <li>
            <time>8 Dec</time>
            <span>The Ethereum Foundation backs Q1 2027 for quantum-safe accounts.</span>
          </li>
          <li>
            <time className="is-first">17 Dec</time>
            <span>
              Zcash turns on quantum-safe addresses for transparent ZEC. Solana pulls its target
              forward to February.
            </span>
          </li>
        </ol>
      </div>
      <div className="pq-card pq-threat">
        <h2>How close is the threat?</h2>
        <p className="pq-threat-big">No quantum computer can break these signatures today.</p>
        <p>
          In March 2026, Google researchers estimated that a future machine with under 500,000
          physical qubits could do it in minutes, about 20 times fewer than earlier estimates. No
          such machine exists yet.
        </p>
        <p>Upgrading a blockchain takes months to years, which is why the work starts now.</p>
        <a className="pq-link" href={GOOGLE_ESTIMATE} {...EXTERNAL}>
          Read Google’s estimate →
        </a>
      </div>
    </section>
  )
}

function Questions({ onShowBn254 }: { onShowBn254: () => void }) {
  return (
    <section className="pq-sec" aria-labelledby="pq-faq">
      <h2 id="pq-faq">Questions</h2>
      <div className="pq-faq">
        <details open>
          <summary>What does “quantum-safe” mean?</summary>
          <p>
            Your coins are guarded by a digital signature. Today’s signatures rest on math a large
            quantum computer could solve. Quantum-safe signatures use different math, built on
            hashes or lattices, that it isn’t known to solve.
          </p>
        </details>
        <details>
          <summary>Do I need to do anything right now?</summary>
          <p>
            For most coins, no: the upgrades aren’t live yet. If you hold ZEC at a transparent
            address, you can already move it to a quantum-safe one in Noir.
          </p>
        </details>
        <details>
          <summary>Is all my ZEC quantum-safe now?</summary>
          <p>
            No. Only ZEC you move to a Quantum-Safe address is, and that address is transparent, so
            its balance and transfers are public. Shielded ZEC stays private but still uses today’s
            signatures. ZEC in the Ironwood pool is built so a future upgrade could recover it.
          </p>
        </details>
        <details>
          <summary>Can I use Ledger or Keystone for quantum-safe ZEC?</summary>
          <p>
            Not yet. In Noir it works with accounts made from a recovery phrase. Hardware wallets
            and imported private keys keep today’s signatures.
          </p>
        </details>
        <details>
          <summary>Will my address change?</summary>
          <p>
            It depends on the chain. On NEAR, and in BNB Chain’s plan, you keep your address and add
            a new key. On Zcash today, you move funds to a new quantum-safe address. Select a chain
            above to see which.
          </p>
        </details>
        <details>
          <summary>Is this the same as the BN254 warning?</summary>
          <p>
            No. BN254 is a weakness in one curve that some privacy apps use, and it needs no quantum
            computer. It doesn’t affect ordinary ETH or BNB in your wallet.{' '}
            <Bn254Link onShow={onShowBn254}>Read the BN254 alert</Bn254Link>
          </p>
        </details>
        <details>
          <summary>Where does this information come from?</summary>
          <p>
            From each project’s own announcements, specs, code and releases. Noir reads them and
            sets each status by the steps at the top of this page, last on{' '}
            {formatDayFirst(PQ_CHECKED)}. Each chain lists its sources and the day it was checked.
            What Noir supports comes from its <a href="/changelog">release notes</a> and the live
            switch for Quantum-Safe ZEC.
          </p>
        </details>
      </div>
    </section>
  )
}

export function PqReadiness({
  market,
  now,
  active,
  onShowBn254
}: {
  market: MarketDocument
  now: number
  /** Whether this tab is the one showing: the panel opens only then */
  active: boolean
  onShowBn254: () => void
}) {
  const zec = quantumSafeZec(market.bonsai ?? null)
  const [scope, setScope] = useState<CardScope>('all')

  // A link to a chain (#chain-zcash) opens its panel, and the panel keeps the address in step
  const [open, setOpen] = useState<string | null>(() => chainFromHash(window.location.hash))
  useEffect(() => {
    const follow = () => setOpen(chainFromHash(window.location.hash))
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])
  const writeHash = (hash: string) => {
    const { pathname, search } = window.location
    window.history.replaceState(window.history.state, '', `${pathname}${search}${hash}`)
  }
  const openChain = (id: string) => {
    setOpen(id)
    writeHash(chainHash(id))
  }
  const closeChain = () => {
    setOpen(null)
    if (chainFromHash(window.location.hash)) writeHash('')
  }
  const shown = useMemo<PanelChain | null>(() => {
    const chain = active ? PQ_MARKET.find(({ id }) => id === open) : undefined
    if (!chain) return null
    // Previous and next stay among Noir's chains, or among the others
    const set = PQ_MARKET.filter(other => isNoirChain(other) === isNoirChain(chain))
    const at = set.indexOf(chain)
    return {
      chain,
      previous: set[(at - 1 + set.length) % set.length],
      next: set[(at + 1) % set.length]
    }
  }, [active, open])

  return (
    <div className="wrap-n pq" id="post-quantum">
      <section className="pq-hero" aria-labelledby="pq-title">
        <div className="pq-hero-copy">
          <p className="pq-eyebrow">Quantum tracker · last checked {formatDayFirst(PQ_CHECKED)}</p>
          <h1 id="pq-title">Is your crypto quantum-safe?</h1>
          <p className="pq-lead">
            A large quantum computer could one day forge the signatures that guard your coins.
            Blockchains are racing to upgrade. Here is where {PQ_MARKET.length} chains stand, what
            Noir does about it, and what you can do today.
          </p>
          <div className="pq-btns">
            <button
              type="button"
              className="pq-btn is-primary is-big"
              onClick={() => openChain('zcash')}
            >
              Protect my transparent ZEC
            </button>
            <a className="pq-btn is-ghost is-big" href="#pq-market">
              See all {PQ_MARKET.length} chains
            </a>
          </div>
          <p className="pq-calm">
            No quantum computer can do this yet. But upgrades take years, so the chains are starting
            now, and you don’t need to act on most coins today.
          </p>
        </div>
        <div className="pq-card pq-herocard">
          <h2>
            Your chains in Noir <span>Can you protect coins today?</span>
          </h2>
          <h3 className="pq-lbl">In Noir now · {NOIR_PQ.length}</h3>
          <ul>
            {BUILT_IN.map(chain => (
              <HeroRow
                key={chain.id}
                chain={chain}
                text={heroStatus(chain, zec, now)}
                onOpen={openChain}
              />
            ))}
          </ul>
          <a className="pq-more" href="#pq-chains" onClick={() => setScope('noir')}>
            <span className="pq-coins">
              {SWAP_PQ.map(chain => (
                <Coin key={chain.id} id={chain.id} />
              ))}
            </span>
            <span>{SWAP_PQ.length} more in Noir →</span>
          </a>
          <h3 className="pq-lbl">Coming in Noir · {SOON_PQ.length}</h3>
          <ul>
            {SOON_PQ.map(chain => (
              <HeroRow
                key={chain.id}
                chain={chain}
                text={heroStatus(chain, zec, now)}
                onOpen={openChain}
              />
            ))}
          </ul>
          <p className="pq-fine">Select a chain for its full progress.</p>
        </div>
      </section>

      <section aria-label="Summary">
        <ul className="pq-stats">
          <li className="pq-card">
            <b className="is-first">
              {countOf('available')} of {PQ_MARKET.length}
            </b>
            <span>
              chains let you use a quantum-safe key on the live network today. Some limit it to new
              wallets or smart contract accounts.
            </span>
            <a className="pq-link" href="#pq-market">
              See which chains →
            </a>
          </li>
          <li className="pq-card">
            <b>
              {countOf('testing', 'planned')} of {PQ_MARKET.length}
            </b>
            <span>
              chains are on the way: {countOf('testing')} run it on test networks and{' '}
              {countOf('planned')} have specs in draft.
            </span>
            <a className="pq-link" href="#pq-upcoming">
              See the dates to watch →
            </a>
          </li>
          <li className="pq-card">
            <b>
              {SAFE_BY_DEFAULT.length} of {PQ_MARKET.length}
            </b>
            <span>
              protects every account by default:{' '}
              {SAFE_BY_DEFAULT.map(({ name }) => name).join(', ')}. Everywhere else it’s available,
              you have to switch yourself.
            </span>
            <a className="pq-link" href="#pq-chains">
              What Noir does about it →
            </a>
          </li>
        </ul>
        <div className="pq-legend">
          <span className="pq-lbl">How to read the status</span>
          {([...PQ_STEPS, 'none'] as const).map(status => (
            <span key={status}>
              <Bars status={status} />
              <b>{STATUS_LABELS[status]}</b> {STATUS_HINTS[status]}
            </span>
          ))}
        </div>
      </section>

      <ChainCards now={now} zec={zec} scope={scope} onScope={setScope} onOpen={openChain} />
      <Market onOpen={openChain} />
      <Tips zec={zec} onOpen={openChain} />

      <Upcoming now={now} onOpen={openChain} />
      <Why onShowBn254={onShowBn254} />
      <Questions onShowBn254={onShowBn254} />

      <section className="pq-sec" aria-labelledby="pq-cta">
        <div className="pq-cta">
          <div>
            <h2 id="pq-cta">Privacy that’s built to last.</h2>
            <p>
              Noir is a privacy-first multichain wallet.{' '}
              {zec === 'live'
                ? 'Quantum-safe signing for transparent ZEC is live today, and each chain follows as it ships.'
                : 'Quantum-safe signing for transparent ZEC is rolling out, and each chain follows as it ships.'}
            </p>
          </div>
          <a className="pq-btn is-primary is-big" {...walletLinkProps}>
            Get Noir for Chrome
          </a>
        </div>
      </section>

      <p id="pq-sources" className="pq-source">
        Each chain’s status is set by Noir from the project’s own sources, last checked{' '}
        {formatDayFirst(PQ_CHECKED)}. Information only, not investment or security advice. Dates are
        each project’s own targets. This tracker never asks for a wallet connection or recovery
        phrase.
      </p>

      <PqChainPanel shown={shown} zec={zec} now={now} onOpen={openChain} onClose={closeChain} />
    </div>
  )
}
