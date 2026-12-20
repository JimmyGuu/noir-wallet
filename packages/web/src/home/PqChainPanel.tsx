/**
 * The quantum tracker's side panel for one chain: the four steps, what the status means, what Noir
 * does, the history and what comes next, the eight parts of the network and the sources. Stages
 * and sources are PQ Tracker's, live; the nine chains in Noir or coming to it also have our notes
 * (privacy/pq-notes.ts).
 */
import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import { SOCIAL } from './content'
import { Bars, ChainName, Pill } from './PqMarks'
import { formatDayFirst } from './privacy/format'
import { PQTRACKER_CHAINS, type PqOverride, type QuantumSafeZec } from './privacy/pq'
import { NOTES_CHECKED, PQ_NOTES, currentNotes, isAhead } from './privacy/pq-notes'
import {
  PART_NOTES,
  PQ_STEPS,
  STATUS_LABELS,
  chainGroup,
  chainName,
  chainStatus,
  partStatus,
  partWords,
  statusStep,
  usesAppsStage,
  type PqStatus
} from './privacy/pq-status'
import { PQ_METRICS, type PqChain } from './privacy/types'
import { walletLinkProps } from './walletStore'

const X_URL = SOCIAL.find(link => link.name === 'x')?.href
const EXTERNAL = { target: '_blank', rel: 'noopener noreferrer' } as const

/** What a status means for a holder, for the chains we keep no notes on */
const MEANING: Readonly<Record<PqStatus, string>> = {
  available:
    'You can opt in to a quantum-safe key on the live network. It is not automatic, and support varies by wallet.',
  testing:
    'Quantum-safe accounts run on test networks only. Accounts on the live network still use today’s signatures.',
  planned:
    'There is a written proposal for quantum-safe accounts, and nothing to switch on yet. Accounts still use today’s signatures.',
  research:
    'The options are still being studied, and nothing is proposed for accounts yet. They still use today’s signatures.'
}

function Ladder({ status, anyDefault }: { status: PqStatus; anyDefault: boolean }) {
  const at = statusStep(status)
  return (
    <div className={`pq-ladder is-${status}`}>
      <div className="pq-ladder-head">
        <span>Can you protect your coins?</span>
        <b>
          Step {at} of 4 · {STATUS_LABELS[status]}
        </b>
      </div>
      <ol>
        {PQ_STEPS.map((step, index) => (
          <li
            key={step}
            className={index + 1 < at ? 'is-done' : index + 1 === at ? 'is-now' : undefined}
            aria-current={index + 1 === at ? 'step' : undefined}
          >
            <i />
            <span>{STATUS_LABELS[step]}</span>
          </li>
        ))}
      </ol>
      {anyDefault ? null : (
        <p className="pq-fine">No chain turns quantum-safe accounts on by default yet.</p>
      )}
    </div>
  )
}

function NoirBox({ chain, zec }: { chain: PqChain; zec: QuantumSafeZec }) {
  const group = chainGroup(chain)
  const name = chainName(chain)
  const notes = currentNotes(chain)
  if (chain.id === 'zcash') {
    const live = zec === 'live'
    return (
      <div className={live ? 'pq-noirbox is-live' : 'pq-noirbox'}>
        <b>
          {live ? 'In Noir · live for public ZEC' : 'In Noir · Quantum-Safe ZEC is rolling out'}
        </b>
        <p>
          With Noir 2.2.1 or later you can move ZEC from Legacy or Shield to a Quantum-Safe public
          address{live ? '' : ' once it is switched on for your install'}. Transfers and amounts at
          that address are public.
        </p>
        <div className="pq-btns">
          <a className="pq-btn is-primary" {...walletLinkProps}>
            Get Noir Wallet
          </a>
          <a className="pq-btn is-ghost" href="/changelog">
            Release notes
          </a>
        </div>
      </div>
    )
  }
  if (group === 'noir') {
    return (
      <div className="pq-noirbox">
        <b>In Noir · standard signing for now</b>
        <p>
          Your {name} account in Noir uses today’s signatures. {notes?.noir}
        </p>
        <div className="pq-btns">
          <a className="pq-btn is-ghost" {...walletLinkProps}>
            Get Noir Wallet
          </a>
        </div>
      </div>
    )
  }
  if (group === 'soon') {
    return (
      <div className="pq-noirbox">
        <b>Coming in Noir 3</b>
        <p>
          Noir plans to add {name}. The release date and quantum-safe signing support are not set
          yet.
        </p>
        <div className="pq-btns">
          <a className="pq-btn is-ghost" href={X_URL} {...EXTERNAL}>
            Follow Noir for updates
          </a>
        </div>
      </div>
    )
  }
  return (
    <div className="pq-noirbox">
      <b>Not in Noir</b>
      <p>Noir tracks {name} for comparison. It is outside Noir’s current support and plans.</p>
    </div>
  )
}

/** The dated history: our own for the nine chains, else the dated sources PQ Tracker cites */
function Progress({ chain }: { chain: PqChain }) {
  const notes = PQ_NOTES[chain.id]
  if (notes) {
    return (
      <>
        <h3>Progress so far</h3>
        <ol className="pq-tl">
          {notes.done.map(item => (
            <li key={item.date + item.title}>
              <time>{item.date}</time>
              <b>{item.title}</b>
              <span>{item.text}</span>
            </li>
          ))}
        </ol>
      </>
    )
  }
  const dated = chain.sources
    .flatMap(source => (source.date ? [{ ...source, date: source.date }] : []))
    .sort((a, b) => b.date.localeCompare(a.date))
  if (dated.length === 0) return null
  return (
    <>
      <h3>Updates so far</h3>
      <p className="pq-fine">Dated announcements and releases behind this status, newest first.</p>
      <ol className="pq-tl">
        {dated.map(source => (
          <li key={source.url}>
            <time>{formatDayFirst(source.date)}</time>
            <b>
              <a href={source.url} {...EXTERNAL}>
                {source.label}
              </a>
            </b>
          </li>
        ))}
      </ol>
    </>
  )
}

function ComingNext({ chain, now }: { chain: PqChain; now: number }) {
  const ahead = currentNotes(chain)?.ahead.filter(item => isAhead(item, now)) ?? []
  const items =
    ahead.length > 0
      ? ahead
      : [
          {
            when: chain.next.date ?? 'No date announced',
            title: chain.next.label ?? 'Next milestone',
            text: chain.next.deliverable ?? ''
          }
        ]
  return (
    <>
      <h3>Coming next</h3>
      <ol className="pq-tl is-next">
        {items.map(item => (
          <li key={item.when + item.title}>
            <time>{item.when}</time>
            <b>{item.title}</b>
            {item.text ? <span>{item.text}</span> : null}
          </li>
        ))}
      </ol>
      <p className="pq-fine">Dates are each team’s own targets and can move.</p>
    </>
  )
}

function Parts({ chain }: { chain: PqChain }) {
  const viaApps = usesAppsStage(chain)
  return (
    <>
      <h3>Across the network</h3>
      <p className="pq-fine">
        Each part of a network upgrades on its own timeline. The status above counts account signing
        only
        {viaApps
          ? `; on ${chainName(chain)} that comes through smart accounts, so it follows the signature checks listed under Apps`
          : ''}
        .
      </p>
      <ul className="pq-parts">
        {PQ_METRICS.map(metric => {
          const part = chain.parts[metric]
          const status = partStatus(part)
          const [name, what] = PART_NOTES[metric]
          return (
            <li key={metric}>
              <div>
                <b>{name}</b>
                <small>{what}</small>
              </div>
              <div className={status ? `pq-part-st is-${status}` : 'pq-part-st'}>
                {status ? <Bars status={status} /> : null}
                <em>{partWords(part, metric)}</em>
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function Research({ chain }: { chain: PqChain }) {
  return (
    <details className="pq-notes">
      <summary>Full research notes</summary>
      <h4>Where it stands</h4>
      <p>{chain.usable ?? 'No note on this yet.'}</p>
      <h4>The plan</h4>
      <p>{chain.direction ?? 'No note on this yet.'}</p>
      {chain.next.deliverable ? (
        <>
          <h4>
            Next milestone
            {chain.next.label ? ` · ${chain.next.label}` : null} ·{' '}
            {chain.next.date ?? 'No date set'}
          </h4>
          <p>{chain.next.deliverable}</p>
        </>
      ) : null}
      <h4>Signature schemes</h4>
      <p>{chain.schemes.length > 0 ? chain.schemes.join(', ') : 'No scheme named yet.'}</p>
    </details>
  )
}

function Sources({
  chain,
  own,
  corrections
}: {
  chain: PqChain
  own: boolean
  corrections: readonly PqOverride[]
}) {
  return (
    <>
      <h3>Sources</h3>
      <ul className="pq-srcs">
        {corrections.map(correction => (
          <li key={correction.part}>
            <a href={correction.source} {...EXTERNAL}>
              {PART_NOTES[correction.part][0]}, corrected by Noir from this source
            </a>
          </li>
        ))}
        {chain.sources.map(source => (
          <li key={source.url}>
            <a href={source.url} {...EXTERNAL}>
              {source.label}
            </a>
            {source.date ? ` · ${formatDayFirst(source.date)}` : null}
          </li>
        ))}
        {own ? null : (
          <li>
            <a href={`${PQTRACKER_CHAINS}${chain.id}/`} {...EXTERNAL}>
              Every source on PQ Tracker
            </a>
          </li>
        )}
      </ul>
      <p className="pq-fine">
        Checked by {own ? 'Noir' : 'PQ Tracker'} {formatDayFirst(chain.checked)}
        {own ? `. PQ Tracker does not list ${chain.name} yet` : null}.
        {PQ_NOTES[chain.id] ? ` Timelines checked by Noir ${formatDayFirst(NOTES_CHECKED)}.` : null}
      </p>
    </>
  )
}

function CopyLink({ name }: { name: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2400)
    return () => window.clearTimeout(timer)
  }, [copied])
  return (
    <>
      <span className="pq-copied" role="status">
        {copied ? 'Link copied' : ''}
      </span>
      <button
        type="button"
        className="pq-icon"
        aria-label={`Copy link to ${name}`}
        onClick={() => {
          navigator.clipboard.writeText(window.location.href).then(
            () => setCopied(true),
            () => undefined
          )
        }}
      >
        <Icon name={copied ? 'check' : 'copy'} />
      </button>
    </>
  )
}

export interface PanelChain {
  readonly chain: PqChain
  /** Whether the entry is ours, not PQ Tracker's */
  readonly own: boolean
  readonly corrections: readonly PqOverride[]
  readonly previous: PqChain
  readonly next: PqChain
}

export function PqChainPanel({
  shown,
  zec,
  anyDefault,
  now,
  onOpen,
  onClose
}: {
  /** The chain to show; null closes the panel */
  shown: PanelChain | null
  zec: QuantumSafeZec
  /** Whether any chain has turned quantum-safe accounts on by default */
  anyDefault: boolean
  now: number
  onOpen: (id: string) => void
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const id = shown?.chain.id ?? null
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (id === null) {
      dialog.close()
      return
    }
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
    closeRef.current?.focus({ preventScroll: true })
  }, [id])

  return (
    <dialog
      ref={dialogRef}
      className="pq-panel"
      aria-labelledby="pq-panel-title"
      onClose={onClose}
      onClick={event => {
        // The panel's content covers it, so a click on the dialog itself is on the backdrop
        if (event.target === event.currentTarget) onClose()
      }}
    >
      {shown ? (
        <div>
          <div className="pq-panel-top">
            <h2 id="pq-panel-title">
              <ChainName chain={shown.chain} />
            </h2>
            <div className="pq-panel-acts">
              <CopyLink key={shown.chain.id} name={chainName(shown.chain)} />
              <button
                ref={closeRef}
                type="button"
                className="pq-icon"
                aria-label="Close"
                onClick={onClose}
              >
                <Icon name="close" />
              </button>
            </div>
          </div>
          <div className="pq-panel-body" key={shown.chain.id}>
            <p className="pq-panel-meta">
              <Pill status={chainStatus(shown.chain)} />
              <span>Checked {formatDayFirst(shown.chain.checked)}</span>
            </p>
            <Ladder status={chainStatus(shown.chain)} anyDefault={anyDefault} />
            <h3>What this means for you</h3>
            <p>{currentNotes(shown.chain)?.meaning ?? MEANING[chainStatus(shown.chain)]}</p>
            <NoirBox chain={shown.chain} zec={zec} />
            {currentNotes(shown.chain) ? (
              <dl className="pq-facts">
                {currentNotes(shown.chain)?.facts.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <>
                <h3>Where it stands</h3>
                <p>{shown.chain.usable ?? 'No note on this yet.'}</p>
              </>
            )}
            <Progress chain={shown.chain} />
            <ComingNext chain={shown.chain} now={now} />
            <Parts chain={shown.chain} />
            <Research chain={shown.chain} />
            <Sources chain={shown.chain} own={shown.own} corrections={shown.corrections} />
            <div className="pq-panel-nav">
              <button type="button" onClick={() => onOpen(shown.previous.id)}>
                <small>← Previous</small>
                {chainName(shown.previous)}
              </button>
              <button type="button" onClick={() => onOpen(shown.next.id)}>
                <small>Next →</small>
                {chainName(shown.next)}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </dialog>
  )
}
