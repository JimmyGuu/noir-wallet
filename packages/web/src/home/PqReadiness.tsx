/**
 * The quantum tracker, /BN254Monitor's post-quantum tab (?view=pq): whether the chains in Noir can
 * protect coins from a quantum computer today, what to do about it, and where every chain PQ
 * Tracker follows stands. A chain opens in a side panel (PqChainPanel.tsx) with its own address,
 * ?view=pq#chain-zcash.
 *
 * Stages, counts and milestones are live: PQ Tracker's, with the corrections and entries in
 * privacy/pq.ts, folded into four plain steps by privacy/pq-status.ts. They come with the rest of
 * the market document; the snapshot saved with the site stands in until the privacy-data Worker
 * answers. Our own words on Noir's chains are in privacy/pq-notes.ts.
 */
import './pq-readiness.css'
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { prefersReducedMotion } from './motion'
import { PqChainPanel, type PanelChain } from './PqChainPanel'
import { Bars, ChainName, Chevron, Pill } from './PqMarks'
import { formatAgo, formatDayFirst } from './privacy/format'
import {
  COMING_SOON,
  NOIR_CHAINS,
  PQTRACKER_CHAINS,
  addOwnChains,
  applyOverrides,
  isPqStale,
  matchesPqSearch,
  pqUpdatedAt,
  quantumSafeZec,
  type QuantumSafeZec
} from './privacy/pq'
import { PQ_UPCOMING, currentNotes, isAhead } from './privacy/pq-notes'
import { BONSAI_SNAPSHOT, PQ_SNAPSHOT } from './privacy/pq-snapshot'
import {
  PART_NOTES,
  PQ_STEPS,
  STATUS_HINTS,
  STATUS_LABELS,
  byStatus,
  chainFromHash,
  chainGroup,
  chainHash,
  chainName,
  chainStatus,
  statusGroups,
  usesAppsStage,
  type PqStatus,
  type StatusGroup
} from './privacy/pq-status'
import type { MarketDocument, PqChain } from './privacy/types'
import { docsUrlFor, walletLinkProps } from './walletStore'

const EXTERNAL = { target: '_blank', rel: 'noopener noreferrer' } as const
const GOOGLE_ESTIMATE =
  'https://research.google/blog/safeguarding-cryptocurrency-by-disclosing-quantum-vulnerabilities-responsibly/'
const DOCS_FAQ = `${docsUrlFor(typeof window === 'undefined' ? '' : window.location.hostname)}faq/`
/** Chains the Researching column lists before "+N more" */
const RESEARCH_SHOWN = 10

type OpenChain = (id: string) => void

function heroStatus(chain: PqChain, zec: QuantumSafeZec, now: number): string {
  if (chain.id === 'zcash') return zec === 'live' ? 'Quantum-safe in Noir' : 'Rolling out in Noir'
  const label = STATUS_LABELS[chainStatus(chain)]
  const hint = currentNotes(chain)?.hint
  if (!hint || !isAhead(hint, now)) return label
  return hint.text.startsWith('on ') ? `${label} ${hint.text}` : `${label} · ${hint.text}`
}

function HeroRow({ chain, text, onOpen }: { chain: PqChain; text: string; onOpen: OpenChain }) {
  const status = chainStatus(chain)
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
  onOpen
}: {
  chain: PqChain
  zec: QuantumSafeZec
  onOpen: OpenChain
}) {
  const status = chainStatus(chain)
  const notes = currentNotes(chain)
  const soon = chainGroup(chain) === 'soon'
  const live = chain.id === 'zcash' && zec === 'live'
  const milestone = [chain.next.label, chain.next.date].filter(Boolean).join(' · ')
  return (
    <article className={`pq-card pq-ccard${live ? ' is-live' : ''}${soon ? ' is-soon' : ''}`}>
      <h3>
        <ChainName chain={chain} />
        <Pill status={status} />
      </h3>
      <Bars status={status} />
      <p>
        <b>Today:</b> {notes?.today ?? chain.usable ?? 'no note on this yet.'}
      </p>
      <p>
        <b>Next:</b> {notes?.next ?? (milestone || 'no date announced.')}
      </p>
      <p className="pq-ccard-noir">
        <b>
          {soon
            ? 'Coming in Noir.'
            : live
              ? 'Live in Noir 2.2.1 and later.'
              : chain.id === 'zcash'
                ? 'Rolling out in Noir.'
                : 'In Noir.'}
        </b>{' '}
        {notes?.noir}
      </p>
      {chain.id === 'zcash' && notes ? (
        <p className="pq-fine">Bonsai’s outside security audit is still in progress.</p>
      ) : null}
      <div className="pq-ccard-foot">
        <button type="button" className="pq-link" onClick={() => onOpen(chain.id)}>
          See full progress →
        </button>
        {live ? (
          <a className="pq-btn is-primary" {...walletLinkProps}>
            Get Noir
          </a>
        ) : null}
      </div>
    </article>
  )
}

type CardScope = 'all' | 'noir' | 'soon'

function ChainCards({
  noir,
  soon,
  zec,
  onOpen
}: {
  noir: readonly PqChain[]
  soon: readonly PqChain[]
  zec: QuantumSafeZec
  onOpen: OpenChain
}) {
  const [scope, setScope] = useState<CardScope>('all')
  const scopes: readonly (readonly [CardScope, string, readonly PqChain[]])[] = [
    ['all', `All ${noir.length + soon.length}`, [...noir, ...soon]],
    ['noir', `In Noir now · ${noir.length}`, noir],
    ['soon', `Coming in Noir · ${soon.length}`, soon]
  ]
  const shown = scopes.find(([key]) => key === scope)?.[2] ?? []
  return (
    <section className="pq-sec" aria-labelledby="pq-chains">
      <div className="pq-sec-head">
        <div>
          <h2 id="pq-chains">Noir’s chains, one by one</h2>
          <p className="pq-sub">What works today, what comes next, and what Noir does about it.</p>
        </div>
        <div className="pq-pills" role="group" aria-label="Show chains">
          {scopes.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={scope === key}
              onClick={() => setScope(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="pq-cards">
        {shown.map(chain => (
          <ChainCard key={chain.id} chain={chain} zec={zec} onOpen={onOpen} />
        ))}
      </div>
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
          <h3>Hold ZEC? Make it quantum-safe.</h3>
          <p>
            In Noir 2.2.1 or later, move your ZEC to a Quantum-Safe public address
            {zec === 'live' ? '' : ' once it is switched on for your install'}. Only a quantum-safe
            signature can spend it. Amounts at that address are public.
          </p>
          <button type="button" className="pq-link" onClick={() => onOpen('zcash')}>
            See how it works →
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

function Board({
  groups,
  onFilter,
  onOpen
}: {
  groups: readonly StatusGroup[]
  onFilter: (status: PqStatus) => void
  onOpen: OpenChain
}) {
  const [expanded, setExpanded] = useState(false)
  return (
    <>
      <div className="pq-stack">
        {groups
          .filter(({ chains }) => chains.length > 0)
          .map(({ status, chains }) => (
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
        {groups.map(({ status, chains }) => {
          const cap = status === 'research' && !expanded ? RESEARCH_SHOWN : chains.length
          return (
            <div key={status} className={`pq-card pq-col is-${status}`}>
              <h3>
                {STATUS_LABELS[status]} <span>{chains.length}</span>
              </h3>
              <div className="pq-chips">
                {chains.slice(0, cap).map(chain => (
                  <button
                    key={chain.id}
                    type="button"
                    className={chainGroup(chain) === 'market' ? 'pq-chip' : 'pq-chip is-noir'}
                    onClick={() => onOpen(chain.id)}
                  >
                    {chainName(chain)}
                  </button>
                ))}
                {chains.length > cap ? (
                  <button type="button" className="pq-more" onClick={() => setExpanded(true)}>
                    +{chains.length - cap} more
                  </button>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}

type ListFilter = PqStatus | 'all'

const IN_NOIR = { noir: 'In Noir', soon: 'Coming', market: 'Not in Noir' } as const

function FullList({
  chains,
  groups,
  filter,
  onFilter,
  onOpen
}: {
  chains: readonly PqChain[]
  groups: readonly StatusGroup[]
  filter: ListFilter
  onFilter: (filter: ListFilter) => void
  onOpen: OpenChain
}) {
  const [query, setQuery] = useState('')
  const shown = byStatus(chains).filter(
    chain => (filter === 'all' || chainStatus(chain) === filter) && matchesPqSearch(chain, query)
  )
  const filters: readonly (readonly [ListFilter, string])[] = [
    ['all', `All ${chains.length}`],
    ...groups.map(
      group => [group.status, `${STATUS_LABELS[group.status]} · ${group.chains.length}`] as const
    )
  ]
  return (
    <div className="pq-card pq-all">
      <div className="pq-all-tools">
        <input
          type="search"
          value={query}
          aria-label="Search all chains"
          placeholder="Search chain, ticker or scheme"
          autoComplete="off"
          spellCheck={false}
          onChange={event => setQuery(event.target.value)}
        />
        <div className="pq-pills" role="group" aria-label="Filter by status">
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
      </div>
      <ul className="pq-rows">
        {shown.map(chain => {
          const group = chainGroup(chain)
          return (
            <li key={chain.id}>
              <button type="button" className="pq-arow" onClick={() => onOpen(chain.id)}>
                <ChainName chain={chain} />
                <span>
                  <Pill status={chainStatus(chain)} />
                </span>
                <span className="pq-arow-next">
                  {chain.next.label ?? 'Next milestone'}
                  <small>{chain.next.date ?? 'No date announced'}</small>
                </span>
                <span className={group === 'noir' ? 'pq-arow-in is-noir' : 'pq-arow-in'}>
                  {IN_NOIR[group]}
                </span>
                <Chevron />
              </button>
            </li>
          )
        })}
      </ul>
      <p className="pq-fine" role="status">
        {shown.length === 0 ? 'No chains match. Try a name, ticker or scheme. ' : null}
        {shown.length} of {chains.length} chains shown
      </p>
    </div>
  )
}

function Upcoming({
  chains,
  now,
  onOpen
}: {
  chains: readonly PqChain[]
  now: number
  onOpen: OpenChain
}) {
  const items = PQ_UPCOMING.filter(item => isAhead(item, now)).flatMap(item => {
    const chain = chains.find(candidate => candidate.id === item.chain)
    // A chain whose status has moved on since the note was written may have met its milestone
    return chain && currentNotes(chain) ? [{ ...item, name: chainName(chain) }] : []
  })
  if (items.length === 0) return null
  return (
    <div className="pq-card pq-upcoming">
      <h3>
        Coming up <span>Dates are each team’s own targets and can slip</span>
      </h3>
      <ul>
        {items.map((item, index) => (
          <li key={item.chain + item.when}>
            <button type="button" className="pq-urow" onClick={() => onOpen(item.chain)}>
              <time className={index === 0 ? 'is-first' : undefined}>{item.when}</time>
              <span>
                <b>{item.name}</b> · {item.text}
              </span>
              <Chevron />
            </button>
          </li>
        ))}
      </ul>
    </div>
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
        <h2>Why every chain moved in December</h2>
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
              Zcash turns on quantum-safe addresses on mainnet. Solana pulls its target forward to
              February.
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

function Questions({ viaApps, onShowBn254 }: { viaApps: string; onShowBn254: () => void }) {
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
            For most coins, no: the upgrades aren’t live yet. If you hold ZEC, you can already move
            it to a quantum-safe address in Noir.
          </p>
        </details>
        <details>
          <summary>Is quantum-safe ZEC private?</summary>
          <p>
            No. Amounts and transfers at a Quantum-Safe public address are visible on-chain.
            Shielded ZEC stays private but still uses today’s signatures; ZEC in the Ironwood pool
            is built so a future upgrade could recover it.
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
          <summary>Where does this data come from?</summary>
          <p>
            Chain stages come from AltLayer’s{' '}
            <a href={PQTRACKER_CHAINS} {...EXTERNAL}>
              PQ Tracker
            </a>
            , read every 15 minutes, and each chain’s own announcements. {viaApps}Noir’s own status
            follows its RPC registry and <a href="/changelog">release notes</a>.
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
  const { data, applied, added } = useMemo(() => {
    const corrected = applyOverrides(market.pq ?? PQ_SNAPSHOT)
    return { applied: corrected.applied, ...addOwnChains(corrected.data) }
  }, [market.pq])
  const bonsai = market.bonsai ?? BONSAI_SNAPSHOT
  const zec = quantumSafeZec(bonsai)
  const chains = data.chains
  const groups = useMemo(() => statusGroups(chains), [chains])
  const pick = (ids: readonly string[]) =>
    ids.flatMap(id => chains.find(chain => chain.id === id) ?? [])
  const noir = pick(NOIR_CHAINS)
  const soon = pick(COMING_SOON)

  const [listed, setListed] = useState(false)
  const [filter, setFilter] = useState<ListFilter>('all')
  const listRef = useRef<HTMLDivElement>(null)
  const [scrollToList, setScrollToList] = useState(false)
  useEffect(() => {
    if (!scrollToList) return
    listRef.current?.scrollIntoView({
      behavior: prefersReducedMotion() ? 'instant' : 'smooth',
      block: 'start'
    })
    setScrollToList(false)
  }, [scrollToList])
  const showList = (next: ListFilter) => {
    setFilter(next)
    setListed(true)
    setScrollToList(true)
  }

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
    const chain = active ? chains.find(candidate => candidate.id === open) : undefined
    if (!chain) return null
    // Previous and next stay among Noir's nine chains, or run through the whole market
    const order = chainGroup(chain) === 'market' ? byStatus(chains) : [...noir, ...soon]
    const at = order.indexOf(chain)
    return {
      chain,
      own: added.includes(chain),
      corrections: applied.filter(override => override.chain === chain.id),
      previous: order[(at - 1 + order.length) % order.length],
      next: order[(at + 1) % order.length]
    }
  }, [active, open, chains, added, applied])

  const available = groups.find(group => group.status === 'available')?.chains.length ?? 0
  const byDefault = chains.filter(chain => chain.parts.accounts === 'default').length
  const viaApps = chains.filter(usesAppsStage).map(chainName)
  const updatedAt = pqUpdatedAt(data, bonsai)
  const stale = isPqStale(updatedAt, now)
  const seeAll = `See all ${chains.length} chains`

  return (
    <div className="wrap-n pq" id="post-quantum">
      <section className="pq-hero" aria-labelledby="pq-title">
        <div className="pq-hero-copy">
          <p className="pq-eyebrow">
            Post-quantum tracker ·{' '}
            {stale ? <span className="pq-stale">stale data, read </span> : 'updated '}
            {formatAgo(updatedAt, now).replace(/^Just now$/, 'just now')}
          </p>
          <h1 id="pq-title">Is your crypto quantum-safe?</h1>
          <p className="pq-lead">
            A large quantum computer could one day forge the signatures that guard your coins.
            Blockchains are racing to upgrade. Here is where every chain in Noir stands, and what
            you can do today.
          </p>
          <div className="pq-btns">
            <button
              type="button"
              className="pq-btn is-primary is-big"
              onClick={() => openChain('zcash')}
            >
              Make my ZEC quantum-safe
            </button>
            <button
              type="button"
              className="pq-btn is-ghost is-big"
              onClick={() => showList('all')}
            >
              {seeAll}
            </button>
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
          <h3 className="pq-lbl">In Noir now · {noir.length}</h3>
          <ul>
            {noir.map(chain => (
              <HeroRow
                key={chain.id}
                chain={chain}
                text={heroStatus(chain, zec, now)}
                onOpen={openChain}
              />
            ))}
          </ul>
          <h3 className="pq-lbl">Coming in Noir · {soon.length}</h3>
          <ul>
            {soon.map(chain => (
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
              {zec === 'live' ? 1 : 0} of {noir.length}
            </b>
            <span>
              {zec === 'live'
                ? 'chains in Noir today let you go quantum-safe in the app: Zcash'
                : 'chains in Noir are quantum-safe for every install; Zcash is rolling out'}
            </span>
            <button type="button" className="pq-link" onClick={() => openChain('zcash')}>
              Open Zcash →
            </button>
          </li>
          <li className="pq-card">
            <b>
              {available} of {chains.length}
            </b>
            <span>chains across the market let you opt in to quantum-safe accounts</span>
            <button type="button" className="pq-link" onClick={() => showList('available')}>
              See which chains →
            </button>
          </li>
          <li className="pq-card">
            <b>{byDefault}</b>
            <span>
              {byDefault === 0
                ? 'chains protect your account by default. Every upgrade so far is opt-in.'
                : `${byDefault === 1 ? 'chain protects' : 'chains protect'} your account by default. Every other upgrade so far is opt-in.`}
            </span>
          </li>
        </ul>
        <div className="pq-legend">
          <span className="pq-lbl">How to read the status</span>
          {PQ_STEPS.map(status => (
            <span key={status}>
              <Bars status={status} />
              <b>{STATUS_LABELS[status]}</b> {STATUS_HINTS[status]}
            </span>
          ))}
        </div>
      </section>

      <ChainCards noir={noir} soon={soon} zec={zec} onOpen={openChain} />
      <Tips zec={zec} onOpen={openChain} />

      <section className="pq-sec" aria-labelledby="pq-market">
        <div className="pq-sec-head">
          <div>
            <h2 id="pq-market">The whole market at a glance</h2>
            <p className="pq-sub">
              {chains.length} chains, sorted by one question: can you move your coins to a
              quantum-safe key on the live network? Highlighted chains are in Noir or coming to it.
              Select any chain.
            </p>
          </div>
        </div>
        <Board groups={groups} onFilter={showList} onOpen={openChain} />
        <div ref={listRef} id="pq-list" className="pq-list" hidden={!listed}>
          {listed ? (
            <FullList
              chains={chains}
              groups={groups}
              filter={filter}
              onFilter={setFilter}
              onOpen={openChain}
            />
          ) : null}
        </div>
        <p className="pq-center">
          <button
            type="button"
            className="pq-btn is-ghost"
            aria-expanded={listed}
            aria-controls="pq-list"
            onClick={() => (listed ? setListed(false) : showList('all'))}
          >
            {listed ? 'Hide the full list' : seeAll}
          </button>
        </p>
        <Upcoming chains={chains} now={now} onOpen={openChain} />
      </section>

      <Why onShowBn254={onShowBn254} />
      <Questions
        viaApps={
          viaApps.length > 0
            ? `One change: ${viaApps.join(' and ')} shows as Testing, because its quantum-safe signature checks run on a test network, as BNB Chain’s do. `
            : ''
        }
        onShowBn254={onShowBn254}
      />

      <section className="pq-sec" aria-labelledby="pq-cta">
        <div className="pq-cta">
          <div>
            <h2 id="pq-cta">Privacy that’s built to last.</h2>
            <p>
              Noir is a privacy-first multichain wallet.{' '}
              {zec === 'live'
                ? 'Quantum-safe ZEC is live today, and each chain follows as it ships.'
                : 'Quantum-safe ZEC is rolling out, and each chain follows as it ships.'}
            </p>
          </div>
          <a className="pq-btn is-primary is-big" {...walletLinkProps}>
            Get Noir for Chrome
          </a>
        </div>
      </section>

      <p id="pq-sources" className="pq-source">
        Stages and milestones:{' '}
        <a href={PQTRACKER_CHAINS} {...EXTERNAL}>
          PQ Tracker (pqtracker.xyz)
        </a>
        , {formatDayFirst(data.generatedAt)}.{' '}
        {applied.length > 0 ? (
          <>
            Corrected from primary sources:{' '}
            {applied.map((override, index) => (
              <span key={`${override.chain}-${override.part}`}>
                {index > 0 ? ', ' : null}
                <a href={override.source} {...EXTERNAL}>
                  {chains.find(chain => chain.id === override.chain)?.name ?? override.chain}{' '}
                  {PART_NOTES[override.part][0].toLowerCase()}
                </a>
              </span>
            ))}
            .{' '}
          </>
        ) : null}
        {added.length > 0 ? (
          <>
            Added by Noir from primary sources:{' '}
            {added.map((chain, index) => (
              <span key={chain.id}>
                {index > 0 ? ', ' : null}
                <a href={chain.sources[0]?.url} {...EXTERNAL}>
                  {chain.name}
                </a>
                , checked {formatDayFirst(chain.checked)}
              </span>
            ))}
            .{' '}
          </>
        ) : null}
        Information only, not investment or security advice. Dates are each project’s own targets.
        This tracker never asks for a wallet connection or recovery phrase.
      </p>

      <PqChainPanel
        shown={shown}
        zec={zec}
        anyDefault={byDefault > 0}
        now={now}
        onOpen={openChain}
        onClose={closeChain}
      />
    </div>
  )
}
