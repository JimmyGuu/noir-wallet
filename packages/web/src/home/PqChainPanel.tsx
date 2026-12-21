/**
 * The quantum tracker's side panel for one chain: the four steps, what the status means, what Noir
 * does and how to use it, the history, what comes next and the project's own sources. The words are
 * in privacy/pq-notes.ts. A chain outside Noir has a shorter panel, from privacy/pq-others.ts.
 */
import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import { SOCIAL } from './content'
import { ChainName, Pill, ZecSplit, Checked } from './PqMarks'
import type { QuantumSafeZec } from './privacy/pq'
import { chainGuide } from './privacy/pq-guide'
import { isNoirChain, type MarketChain } from './privacy/pq-market'
import { isAhead, type PqChain } from './privacy/pq-notes'
import { PQ_STEPS, STATUS_LABELS, chainGroup, statusStep, type PqStatus } from './privacy/pq-status'
import { docsUrlFor } from './walletStore'

const X_URL = SOCIAL.find(link => link.name === 'x')?.href
const EXTERNAL = { target: '_blank', rel: 'noopener noreferrer' } as const

function Ladder({ status, note }: { status: PqStatus; note?: string }) {
  const at = statusStep(status)
  return (
    <div className={`pq-ladder is-${status}`}>
      <div className="pq-ladder-head">
        <span>Can you protect your assets?</span>
        <b>
          {at > 0 ? `Step ${at} of 4 · ` : ''}
          {STATUS_LABELS[status]}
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
      {note ? <p className="pq-fine">{note}</p> : null}
    </div>
  )
}

function NoirBox({ chain, zec }: { chain: PqChain; zec: QuantumSafeZec }) {
  const { name } = chain
  if (chain.id === 'zcash') {
    const live = zec === 'live'
    return (
      <div className={live ? 'pq-noirbox is-live' : 'pq-noirbox'}>
        <b>
          {live
            ? 'In Noir · live for transparent ZEC'
            : 'In Noir · rolling out for transparent ZEC'}
        </b>
        <p>
          With Noir 2.2.1 or later you can move ZEC to a Quantum-Safe address
          {live ? '' : ' once the feature reaches your copy of Noir'}. It is a transparent address,
          so its balance and transfers are public. ZEC you move out of Shield stops being private;
          ZEC in Shield stays private and keeps today’s signatures.
        </p>
        <p className="pq-fine">Bonsai’s outside security audit is still in progress.</p>
      </div>
    )
  }
  if (chainGroup(chain.id) === 'noir') {
    return (
      <div className="pq-noirbox">
        <b>In Noir · standard signing for now</b>
        <p>
          Your {name} account in Noir uses today’s signatures. {chain.noir}
        </p>
      </div>
    )
  }
  return (
    <div className="pq-noirbox">
      <b>Coming in Noir</b>
      <p>
        Noir plans to add {name}. The release date and quantum-safe signing support are not set yet.
      </p>
      <div className="pq-btns">
        <a className="pq-btn is-ghost" href={X_URL} {...EXTERNAL}>
          Follow Noir for updates
        </a>
      </div>
    </div>
  )
}

/** How to use the chain in Noir, with the user guide's pages on it */
function Guide({ chain }: { chain: PqChain }) {
  const guide = chainGuide(chain.id)
  if (!guide) return null
  const docs = docsUrlFor(window.location.hostname)
  return (
    <>
      <h3>
        {guide.steps.length > 0
          ? 'How to move ZEC in Noir'
          : `User guide for ${chain.name} in Noir`}
      </h3>
      {guide.steps.length > 0 ? (
        <ol className="pq-steps">
          {guide.steps.map(step => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      ) : null}
      {guide.limit ? <p className="pq-fine">{guide.limit}</p> : null}
      {guide.steps.length > 0 ? <p className="pq-guide-label">User guide</p> : null}
      <ul className="pq-srcs">
        {guide.links.map(link => (
          <li key={link.path}>
            <a href={docs + link.path} {...EXTERNAL}>
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </>
  )
}

function Progress({ chain }: { chain: PqChain }) {
  if (chain.done.length === 0) return null
  return (
    <>
      <h3>Progress so far</h3>
      <ol className="pq-tl">
        {chain.done.map(item => (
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

function ComingNext({ chain, now }: { chain: PqChain; now: number }) {
  const items = chain.ahead.filter(item => isAhead(item, now))
  if (items.length === 0) return null
  return (
    <>
      <h3>Coming next</h3>
      <ol className="pq-tl is-next">
        {items.map(item => (
          <li key={item.when + item.title}>
            <time>{item.when}</time>
            <b>{item.title}</b>
            <span>{item.text}</span>
          </li>
        ))}
      </ol>
      <p className="pq-fine">Dates are each team’s own targets and can move.</p>
    </>
  )
}

function Sources({ chain }: { chain: MarketChain }) {
  return (
    <>
      <h3>Sources</h3>
      <ul className="pq-srcs">
        {chain.sources.map(source => (
          <li key={source.url}>
            <a href={source.url} {...EXTERNAL}>
              {source.label}
            </a>
          </li>
        ))}
      </ul>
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

/** Everything but the sources for a chain in Noir or coming to it */
function NoirChainBody({ chain, zec, now }: { chain: PqChain; zec: QuantumSafeZec; now: number }) {
  return (
    <>
      <Ladder
        status={chain.status}
        note="None of the chains in Noir or coming to it turns quantum-safe accounts on by default yet."
      />
      {chain.id === 'zcash' ? <ZecSplit chain={chain} /> : null}
      <h3>What this means for you</h3>
      <p>{chain.meaning}</p>
      <p>
        <b>Today:</b> {chain.today}
      </p>
      <p>
        <b>Next:</b> {chain.next}
      </p>
      <NoirBox chain={chain} zec={zec} />
      <Guide chain={chain} />
      <dl className="pq-facts">
        {chain.facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <Progress chain={chain} />
      <ComingNext chain={chain} now={now} />
    </>
  )
}

export interface PanelChain {
  readonly chain: MarketChain
  readonly previous: MarketChain
  readonly next: MarketChain
}

export function PqChainPanel({
  shown,
  zec,
  now,
  onOpen,
  onClose
}: {
  /** The chain to show; null closes the panel */
  shown: PanelChain | null
  zec: QuantumSafeZec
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
      onClose={event => {
        // The event arrives late: by then another chain may have opened the panel again
        if (!event.currentTarget.open) onClose()
      }}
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
              <CopyLink key={shown.chain.id} name={shown.chain.name} />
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
              <Pill status={shown.chain.status} />
              <Checked id={shown.chain.id} now={now} />
            </p>
            {isNoirChain(shown.chain) ? (
              <NoirChainBody chain={shown.chain} zec={zec} now={now} />
            ) : (
              <>
                <Ladder status={shown.chain.status} />
                <h3>Where it stands</h3>
                <p>{shown.chain.text}</p>
                <div className="pq-noirbox">
                  <b>Not in Noir</b>
                  <p>
                    Noir doesn’t support {shown.chain.name}. We check it the same way as Noir’s own
                    chains, against the project’s own sources.
                  </p>
                </div>
              </>
            )}
            <Sources chain={shown.chain} />
            <div className="pq-panel-nav">
              <button type="button" onClick={() => onOpen(shown.previous.id)}>
                <small>← Previous</small>
                {shown.previous.name}
              </button>
              <button type="button" onClick={() => onOpen(shown.next.id)}>
                <small>Next →</small>
                {shown.next.name}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </dialog>
  )
}
