/**
 * /BN254Monitor's post-quantum section, after the BN254 warning: where Noir already signs with
 * post-quantum keys, then how far each chain has got in replacing its elliptic-curve signatures.
 * The table lists the chains in Noir and those coming soon; every other chain PQ Tracker follows
 * folds into one line until asked for. The stages, the corrections and the rules for Noir's own
 * status are in privacy/pq.ts; the figures come with the rest of the market document, and the
 * snapshot saved with the site stands in until the privacy-data Worker answers.
 */
import { useId, useState } from 'react'
import { formatDay } from './privacy/format'
import {
  NU8_EXPECTED,
  NU8_HEIGHT,
  PQTRACKER_CHAINS,
  STAGE_LABELS,
  ZIP_2005_URL,
  accountStages,
  applyOverrides,
  evmAccounts,
  groupChains,
  partLabel,
  quantumSafeZec,
  schemeFamilies,
  stageStep,
  type PqSide,
  type QuantumSafeZec
} from './privacy/pq'
import { BONSAI_SNAPSHOT, PQ_SNAPSHOT } from './privacy/pq-snapshot'
import {
  PQ_STAGES,
  type BonsaiFlags,
  type MarketDocument,
  type PqChain,
  type PqData,
  type PqPart
} from './privacy/types'

/** Stages read longer ago than this are marked as stale */
const STALE_AFTER_MS = 7 * 24 * 60 * 60_000
/** Schemes a row names before "+N" */
const SCHEMES_SHOWN = 2

const ZEC_TAG: Readonly<Record<QuantumSafeZec, string>> = {
  'before-nu8': 'With NU8',
  'switching-on': 'Coming',
  'rolling-out': 'Rolling out',
  live: 'Live'
}

const WHAT_IT_DOES =
  'send ZEC to a Bonsai address, which only a hash-based Bonsai signature can spend, or move your ZEC there.'

function zcashText(status: QuantumSafeZec, bonsai: BonsaiFlags): string {
  const height = NU8_HEIGHT.toLocaleString('en-US')
  switch (status) {
    case 'before-nu8':
      return `Quantum-Safe ZEC in Noir 2.2.0: ${WHAT_IT_DOES} On Mainnet once NU8 activates at block ${height}, expected ${formatDay(NU8_EXPECTED)}.`
    case 'switching-on':
      return `NU8 is live on Mainnet. Quantum-Safe ZEC in Noir 2.2.0 comes next: ${WHAT_IT_DOES}`
    case 'rolling-out':
      return bonsai.nonStore
        ? `Quantum-Safe ZEC is on in Noir 2.2.0 installed outside the Chrome Web Store: ${WHAT_IT_DOES} Chrome Web Store installs get it next.`
        : `Quantum-Safe ZEC is on in Noir 2.2.0 from the Chrome Web Store: ${WHAT_IT_DOES} Other installs get it next.`
    case 'live':
      return `Quantum-Safe ZEC in Noir 2.2.0: ${WHAT_IT_DOES} On Mainnet since NU8 activated at block ${height}.`
  }
}

/** 'A', 'A and B', 'A, B and C' */
function names(chains: readonly PqChain[]): string {
  const all = chains.map(chain => chain.name)
  return all.length < 2 ? (all[0] ?? '') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`
}

/** Where each stage leaves an EVM chain's accounts, in a phrase that takes the chains' names */
function evmPhrase(part: PqPart, many: boolean): string {
  switch (part) {
    case 'default':
    case 'mainnet':
      return `${many ? 'take' : 'takes'} post-quantum account signatures on Mainnet, which Noir does not use yet`
    case 'public-testnet':
      return `${many ? 'run' : 'runs'} post-quantum accounts on a public testnet`
    case 'devnet':
      return `${many ? 'run' : 'runs'} post-quantum accounts only on devnets so far`
    case 'draft-spec':
      return `${many ? 'have' : 'has'} a draft specification`
    default:
      return `${many ? 'are' : 'is'} at research`
  }
}

function evmText(data: PqData): string {
  const stages = evmAccounts(data)
    .map(({ part, chains }) => `${names(chains)} ${evmPhrase(part, chains.length > 1)}`)
    .join('; ')
  return `Noir signs with secp256k1 ECDSA, as every EVM wallet does. ${stages}.`
}

function Meter({ step, follows = false }: { step: number; follows?: boolean }) {
  return (
    <span className={`pd-pq-meter s${step}${follows ? ' is-follow' : ''}`} aria-hidden="true">
      {PQ_STAGES.map((stage, index) => (
        <i key={stage} className={index < step ? 'on' : undefined} />
      ))}
    </span>
  )
}

function Part({ part, side }: { part: PqPart; side: PqSide }) {
  const step = stageStep(part, side)
  const done = side === 'consensus' && part === 'not-applicable'
  const quiet = part === 'follows-l1' || (part === 'not-applicable' && !done)
  return (
    <span className="pd-pq-part">
      <span className="pd-pq-k">{side === 'accounts' ? 'Accounts' : 'Consensus'}</span>
      {quiet && part !== 'follows-l1' ? null : (
        <Meter step={step} follows={part === 'follows-l1'} />
      )}
      <span className={done ? 'pd-pq-st is-done' : quiet ? 'pd-pq-st is-quiet' : 'pd-pq-st'}>
        {partLabel(part, side)}
      </span>
    </span>
  )
}

function ChainRow({ chain }: { chain: PqChain }) {
  const schemes = schemeFamilies(chain.schemes)
  const extra = schemes.length - SCHEMES_SHOWN
  return (
    <li className="pd-pq-row">
      <span className="pd-pq-chain">
        <a href={`${PQTRACKER_CHAINS}${chain.id}/`} target="_blank" rel="noopener noreferrer">
          {chain.name}
        </a>
        <small>
          {chain.symbol} · {chain.layer}
        </small>
      </span>
      <span className="pd-pq-scheme">
        <span className="pd-pq-k">Post-quantum scheme</span>
        {schemes.length === 0 ? (
          <span className="pd-pq-none">None named yet</span>
        ) : (
          <>
            {schemes.slice(0, SCHEMES_SHOWN).join(', ')}
            {extra > 0 ? <span className="pd-pq-none"> +{extra}</span> : null}
          </>
        )}
      </span>
      <Part part={chain.accounts} side="accounts" />
      <Part part={chain.consensus} side="consensus" />
      <span className="pd-pq-next">
        <span className="pd-pq-k">Next milestone</span>
        {chain.next.label ? (
          <>
            <b>{chain.next.label}</b>
            <small>{chain.next.date ?? 'No date set'}</small>
          </>
        ) : (
          <b>{chain.next.date ?? 'No date set'}</b>
        )}
      </span>
    </li>
  )
}

export function PqReadiness({ market, now }: { market: MarketDocument; now: number }) {
  const otherId = useId()
  const [showOther, setShowOther] = useState(false)
  const { data, applied } = applyOverrides(market.pq ?? PQ_SNAPSHOT)
  const bonsai = market.bonsai ?? BONSAI_SNAPSHOT
  const zcash = quantumSafeZec(market.zecstats?.height ?? null, bonsai)
  const { noir, soon, other } = groupChains(data)
  const stale = now - Date.parse(data.fetchedAt) > STALE_AFTER_MS
  return (
    <section id="post-quantum" className="wrap-n pd-sec pd-pq" aria-labelledby="pd-pq-title">
      <h2 id="pd-pq-title" className="pd-h2">
        Post-quantum readiness
      </h2>
      <p className="pd-sub">
        BN254 fails today, without a quantum computer. A large quantum computer would break far
        more: the elliptic-curve signatures behind every wallet and validator on these chains,
        BLS12-381 and Pallas included. Here is how far each chain has got in replacing them, and
        where Noir already signs with post-quantum keys.
      </p>

      <p className="pd-k pd-pq-q">Does Noir sign with post-quantum keys?</p>
      <ul className="pd-pq-answers">
        <li>
          <h3>
            Zcash <span className="pd-pq-tag is-yes">{ZEC_TAG[zcash]}</span>
          </h3>
          <p>{zcashText(zcash, bonsai)}</p>
        </li>
        <li>
          <h3>
            EVM chains <span className="pd-pq-tag is-no">Not yet</span>
          </h3>
          <p>{evmText(data)}</p>
        </li>
        <li>
          <h3>
            Shielded ZEC <span className="pd-pq-tag is-rec">Recoverable</span>
          </h3>
          <p>
            Notes in Ironwood, one of the pools Noir supports, can be recovered under a future
            post-quantum protocol (
            <a href={ZIP_2005_URL} target="_blank" rel="noopener noreferrer">
              ZIP 2005
            </a>
            ). Spending them still uses today’s curves.
          </p>
        </li>
      </ul>

      <p className="pd-pq-legend" aria-hidden="true">
        {PQ_STAGES.map((stage, index) => (
          <span key={stage}>
            <Meter step={index + 1} />
            {STAGE_LABELS[stage]}
          </span>
        ))}
      </p>

      <div className="pd-pq-row pd-pq-head" aria-hidden="true">
        <span>Chain</span>
        <span>Post-quantum scheme</span>
        <span>Accounts</span>
        <span>Consensus</span>
        <span>Next milestone</span>
      </div>
      <h3 className="pd-pq-group">In Noir</h3>
      <ul className="pd-pq-rows">
        {noir.map(chain => (
          <ChainRow key={chain.id} chain={chain} />
        ))}
      </ul>
      <h3 className="pd-pq-group">Coming soon to Noir</h3>
      <ul className="pd-pq-rows">
        {soon.map(chain => (
          <ChainRow key={chain.id} chain={chain} />
        ))}
      </ul>
      <div className="pd-pq-group pd-pq-fold">
        <h3>
          Other chains <small>{other.length} more, tracked by PQ Tracker</small>
        </h3>
        <p className="pd-pq-sum">
          Accounts:{' '}
          {accountStages(other).map(({ part, count }, index) => (
            <span key={part}>
              {index > 0 ? ' · ' : null}
              <b>{count}</b> {partLabel(part, 'accounts').toLowerCase()}
            </span>
          ))}
        </p>
        <button
          type="button"
          className="pd-link"
          aria-expanded={showOther}
          aria-controls={otherId}
          onClick={() => setShowOther(open => !open)}
        >
          {showOther ? 'Show fewer' : `Show all ${other.length}`}
        </button>
      </div>
      <ul id={otherId} className="pd-pq-rows" hidden={!showOther}>
        {other.map(chain => (
          <ChainRow key={chain.id} chain={chain} />
        ))}
      </ul>

      <p className="pd-pq-source">
        Stages and milestones:{' '}
        <a href={PQTRACKER_CHAINS} target="_blank" rel="noopener noreferrer">
          PQ Tracker (pqtracker.xyz)
        </a>
        , checked {formatDay(data.generatedAt)}
        {stale ? <span className="pd-stale"> · Stale data</span> : null}.{' '}
        {applied.length > 0 ? (
          <>
            Corrected from primary sources:{' '}
            {applied.map((override, index) => (
              <span key={`${override.chain}-${override.part}`}>
                {index > 0 ? ', ' : null}
                <a href={override.source} target="_blank" rel="noopener noreferrer">
                  {data.chains.find(chain => chain.id === override.chain)?.name ?? override.chain}{' '}
                  {override.part}
                </a>
              </span>
            ))}
            .{' '}
          </>
        ) : null}
        Accounts: users can move funds to post-quantum signatures through their wallets. Consensus:
        validators sign with post-quantum keys. Noir’s own status follows its RPC registry and the
        Zcash chain. Information only, not investment or security advice.
      </p>
    </section>
  )
}
