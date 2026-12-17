/**
 * The post-quantum section of the BN254 monitor: how far each chain has got in replacing its
 * elliptic-curve signatures, and where Noir already signs with post-quantum keys.
 *
 * The stages come from PQ Tracker (pqtracker.xyz), which checks them by hand against primary
 * sources. Its terms let anyone republish them with credit and a link
 * (https://pqtracker.xyz/legal/terms/#reuse), so the page credits it beside the table and links
 * each chain to its page there. A stage checked against a primary source and found out of date
 * there goes in PQ_OVERRIDES, with that source, and is reported to its maintainers.
 *
 * Noir's own status is worked out, not written down: Quantum-Safe ZEC (Bonsai signatures) is live
 * once the Zcash chain passes NU8's activation height and the RPC registry turns it on for an
 * install channel. Like the rest of privacy/, this module stays free of browser, React and Vite
 * globals.
 */
import {
  PQ_METRICS,
  PQ_STAGES,
  type BonsaiFlags,
  type PqChain,
  type PqData,
  type PqMetric,
  type PqPart,
  type PqSource,
  type PqStage
} from './types'

export const PQTRACKER_URL = 'https://pqtracker.xyz/api/chains.json'
export const PQTRACKER_CHAINS = 'https://pqtracker.xyz/chains/'
export const RPC_REGISTRY_URL = 'https://rpc.zknoir.com/v1/rpc-endpoints'

/** PQ Tracker's ids for the chains in Noir's default build, in the table's order */
export const NOIR_CHAINS: readonly string[] = [
  'ethereum',
  'bnb-chain',
  'base',
  'zcash',
  'arbitrum',
  'polygon'
]
/** Chains the wallet lists as Coming soon (docs/release-workflow.md) */
export const COMING_SOON: readonly string[] = ['bitcoin', 'solana', 'near']
/** The EVM chains among NOIR_CHAINS, which Noir signs for with secp256k1 ECDSA */
export const NOIR_EVM_CHAINS: readonly string[] = NOIR_CHAINS.filter(id => id !== 'zcash')

/** NU8 brings Bonsai signatures to Zcash Mainnet at this height (ZIP 280) */
export const NU8_HEIGHT = 3_685_000
/** When the height was expected to be reached, as the Zcash developers estimated it */
export const NU8_EXPECTED = '2026-12-17'
export const ZIP_2005_URL = 'https://zips.z.cash/zip-2005'

/** PQ Tracker's own names for its stages */
export const STAGE_LABELS: Readonly<Record<PqStage, string>> = {
  research: 'Research',
  'draft-spec': 'Draft spec',
  devnet: 'Devnet',
  'public-testnet': 'Public testnet',
  mainnet: 'Live on mainnet',
  default: 'On by default'
}

/** PQ Tracker's stage values, in its JSON, and what they are here */
const TRACKER_STAGES: Readonly<Record<string, PqPart>> = {
  research: 'research',
  'research-only': 'research',
  'draft-spec': 'draft-spec',
  'devnet-verified': 'devnet',
  'public-testnet': 'public-testnet',
  'mainnet-optional': 'mainnet',
  'default-enabled': 'default',
  'l1-dependent': 'follows-l1',
  'not-applicable': 'not-applicable'
}

/** PQ Tracker's names for the eight parts, in its JSON */
const TRACKER_PARTS: Readonly<Record<PqMetric, string>> = {
  accounts: 'accounts',
  consensus: 'consensus',
  legacy: 'legacyRetirement',
  apps: 'appsAndContracts',
  data: 'dataLayer',
  proofs: 'proofsAndPrivacy',
  bridges: 'bridgesAndSettlement',
  network: 'network'
}

/** The parts as the page names them */
export const METRIC_LABELS: Readonly<Record<PqMetric, string>> = {
  accounts: 'Accounts',
  consensus: 'Consensus',
  legacy: 'Legacy keys',
  apps: 'Apps',
  data: 'Data',
  proofs: 'Proofs',
  bridges: 'Bridges',
  network: 'Network'
}

const PARTS: ReadonlySet<string> = new Set<PqPart>([...PQ_STAGES, 'not-applicable', 'follows-l1'])
/** Longer names from a source are cut, so a stray paragraph cannot stretch the table */
const MAX_TEXT = 120
/** The details a chain opens to are cut at this length */
const MAX_DETAIL = 1000
/** Sources kept per chain; PQ Tracker's chain page lists them all */
const SOURCES_KEPT = 5

/** A stage checked against a primary source and found out of date on PQ Tracker */
export interface PqOverride {
  /** PQ Tracker's chain id */
  readonly chain: string
  readonly part: PqMetric
  /** What PQ Tracker showed when we checked: the correction holds only while it still does */
  readonly was: PqPart
  readonly stage: PqPart
  /** The primary source that shows the stage */
  readonly source: string
  /** When it was checked, YYYY-MM-DD */
  readonly checked: string
}

/**
 * Stages we checked against a primary source and found out of date on PQ Tracker, each reported
 * to its maintainers too. A correction holds only while PQ Tracker still shows the stage it
 * corrected (`was`): once PQ Tracker changes that stage, whichever way, the correction stops, so
 * it can never hold back a newer stage, and the hourly check (pq-checks.ts) asks for it to be
 * reviewed and removed.
 */
export const PQ_OVERRIDES: readonly PqOverride[] = [
  // NU8 activated on Mainnet at block 3,685,000 on 17 Dec 2026 (ZIP 280), with opt-in
  // post-quantum transparent outputs spent with Bonsai signatures (ZIPs 273 and 274). That day
  // PQ Tracker's text said so, but it still graded Zcash's accounts as Public testnet.
  {
    chain: 'zcash',
    part: 'accounts',
    was: 'public-testnet',
    stage: 'mainnet',
    source: 'https://zips.z.cash/zip-0280',
    checked: '2026-12-17'
  }
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isTime(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
}

export function isDay(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
  )
}

function text(value: unknown, max = MAX_TEXT): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.replace(/\s+/g, ' ').trim()
  if (trimmed === '') return null
  return trimmed.length > max ? `${trimmed.slice(0, max - 1).trimEnd()}…` : trimmed
}

function detail(value: unknown): string | null {
  return text(value, MAX_DETAIL)
}

function isHttps(value: unknown): value is string {
  return typeof value === 'string' && /^https:\/\/[^\s]+$/.test(value)
}

function trackerSources(value: unknown): PqSource[] {
  if (!Array.isArray(value)) return []
  return value
    .flatMap(source => {
      if (!isRecord(source) || !isHttps(source.url)) return []
      const label = text(source.label)
      return label
        ? [{ label, url: source.url, date: isDay(source.date) ? source.date : null }]
        : []
    })
    .slice(0, SOURCES_KEPT)
}

function isNullableText(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

function isPart(value: unknown): value is PqPart {
  return typeof value === 'string' && PARTS.has(value)
}

function trackerStage(component: unknown): PqPart | null {
  return isRecord(component) && typeof component.stage === 'string'
    ? (TRACKER_STAGES[component.stage] ?? null)
    : null
}

function trackerChain(value: unknown): PqChain | null {
  if (!isRecord(value) || !isRecord(value.components)) return null
  const id = value.id
  const name = text(value.name)
  const symbol = text(value.symbol)
  const components = value.components
  const parts = Object.fromEntries(
    PQ_METRICS.map(metric => [metric, trackerStage(components[TRACKER_PARTS[metric]])])
  ) as Record<PqMetric, PqPart | null>
  if (
    typeof id !== 'string' ||
    !/^[a-z0-9-]+$/.test(id) ||
    !name ||
    !symbol ||
    (value.layer !== 'l1' && value.layer !== 'l2') ||
    !isDay(value.lastVerified) ||
    PQ_METRICS.some(metric => parts[metric] === null)
  ) {
    return null
  }
  const keys = isRecord(value.keys) ? value.keys : {}
  const schemes = Array.isArray(keys.pqSchemes)
    ? keys.pqSchemes.flatMap(scheme => {
        const schemeName = isRecord(scheme) ? text(scheme.name) : null
        return schemeName ? [schemeName] : []
      })
    : []
  const milestone = isRecord(value.nextMilestone) ? value.nextMilestone : {}
  const label = text(milestone.shortLabel)
  const date = text(milestone.dateLabel)
  return {
    id,
    name,
    symbol,
    layer: value.layer === 'l1' ? 'L1' : 'L2',
    parts: parts as Record<PqMetric, PqPart>,
    schemes,
    next: {
      label: label === 'None' ? null : label,
      date: date && /^next, no date set$/i.test(date) ? 'No date set' : date,
      deliverable: detail(milestone.deliverable)
    },
    usable: detail(value.usableToday),
    direction: detail(value.pqDirection),
    sources: trackerSources(value.sources),
    checked: value.lastVerified
  }
}

/**
 * PQ Tracker's chains.json, trimmed to what the page shows. Any chain it cannot read, or a stage
 * it does not know, rejects the whole file: the last good stages stay up rather than a wrong one.
 */
export function parsePqTracker(value: unknown, fetchedAt: string): PqData | null {
  if (!isRecord(value) || !isTime(value.generatedAt) || !Array.isArray(value.chains)) return null
  const chains: PqChain[] = []
  for (const raw of value.chains) {
    const chain = trackerChain(raw)
    if (!chain) return null
    chains.push(chain)
  }
  const ids = new Set(chains.map(chain => chain.id))
  if (ids.size !== chains.length || [...NOIR_CHAINS, ...COMING_SOON].some(id => !ids.has(id))) {
    return null
  }
  return { fetchedAt, url: PQTRACKER_URL, generatedAt: value.generatedAt, chains }
}

/** The stages as the Worker stores them; null if they are not */
export function readPq(value: unknown): PqData | null {
  if (
    !isRecord(value) ||
    !isTime(value.fetchedAt) ||
    typeof value.url !== 'string' ||
    !isTime(value.generatedAt) ||
    !Array.isArray(value.chains)
  ) {
    return null
  }
  const chains: PqChain[] = []
  for (const chain of value.chains) {
    if (
      !isRecord(chain) ||
      typeof chain.id !== 'string' ||
      typeof chain.name !== 'string' ||
      typeof chain.symbol !== 'string' ||
      (chain.layer !== 'L1' && chain.layer !== 'L2') ||
      !isRecord(chain.parts) ||
      !PQ_METRICS.every(metric => isPart((chain.parts as Record<string, unknown>)[metric])) ||
      !Array.isArray(chain.schemes) ||
      !chain.schemes.every(scheme => typeof scheme === 'string') ||
      !isRecord(chain.next) ||
      !isNullableText(chain.next.label) ||
      !isNullableText(chain.next.date) ||
      !isNullableText(chain.next.deliverable) ||
      !isNullableText(chain.usable) ||
      !isNullableText(chain.direction) ||
      !Array.isArray(chain.sources) ||
      !chain.sources.every(
        source =>
          isRecord(source) &&
          typeof source.label === 'string' &&
          isHttps(source.url) &&
          (source.date === null || isDay(source.date))
      ) ||
      !isDay(chain.checked)
    ) {
      return null
    }
    const parts = chain.parts as Record<PqMetric, PqPart>
    chains.push({
      id: chain.id,
      name: chain.name,
      symbol: chain.symbol,
      layer: chain.layer,
      parts: Object.fromEntries(PQ_METRICS.map(metric => [metric, parts[metric]])) as Record<
        PqMetric,
        PqPart
      >,
      schemes: chain.schemes as string[],
      next: {
        label: chain.next.label,
        date: chain.next.date,
        deliverable: chain.next.deliverable
      },
      usable: chain.usable,
      direction: chain.direction,
      sources: (chain.sources as PqSource[]).map(({ label, url, date }) => ({ label, url, date })),
      checked: chain.checked
    })
  }
  return { fetchedAt: value.fetchedAt, url: value.url, generatedAt: value.generatedAt, chains }
}

/** The Zcash Mainnet entry of Noir's RPC registry: where Quantum-Safe ZEC is switched on */
export function parseBonsai(value: unknown, fetchedAt: string): BonsaiFlags | null {
  if (!isRecord(value) || !Array.isArray(value.chains)) return null
  const zcash = value.chains.find(chain => isRecord(chain) && chain.id === 'zcash-mainnet')
  if (!isRecord(zcash)) return null
  const flags = zcash.bonsaiEnabled
  // No flags at all means it is off on every channel
  if (flags === undefined) {
    return { fetchedAt, url: RPC_REGISTRY_URL, chromeStore: false, nonStore: false }
  }
  if (
    !isRecord(flags) ||
    typeof flags.chromeStore !== 'boolean' ||
    typeof flags.nonStore !== 'boolean'
  ) {
    return null
  }
  return {
    fetchedAt,
    url: RPC_REGISTRY_URL,
    chromeStore: flags.chromeStore,
    nonStore: flags.nonStore
  }
}

/** The flags as the Worker stores them; null if they are not */
export function readBonsai(value: unknown): BonsaiFlags | null {
  return isRecord(value) &&
    isTime(value.fetchedAt) &&
    typeof value.url === 'string' &&
    typeof value.chromeStore === 'boolean' &&
    typeof value.nonStore === 'boolean'
    ? {
        fetchedAt: value.fetchedAt,
        url: value.url,
        chromeStore: value.chromeStore,
        nonStore: value.nonStore
      }
    : null
}

export interface Corrected {
  readonly data: PqData
  /** The overrides that changed a stage */
  readonly applied: readonly PqOverride[]
}

/** PQ Tracker's stages with our corrections on top */
export function applyOverrides(
  data: PqData,
  overrides: readonly PqOverride[] = PQ_OVERRIDES
): Corrected {
  const applied: PqOverride[] = []
  const chains = data.chains.map(chain => {
    let next = chain
    for (const override of overrides) {
      if (
        override.chain === chain.id &&
        override.was !== override.stage &&
        next.parts[override.part] === override.was
      ) {
        next = { ...next, parts: { ...next.parts, [override.part]: override.stage } }
        applied.push(override)
      }
    }
    return next
  })
  return { data: applied.length > 0 ? { ...data, chains } : data, applied }
}

/**
 * How far a part has got, from 0 (follows Ethereum, or nothing to show) to 6 (on by default). A
 * consensus with nothing to replace is already post-quantum, so it counts as done.
 */
export function stageStep(part: PqPart, metric: PqMetric): number {
  if (part === 'not-applicable') return metric === 'consensus' ? PQ_STAGES.length : 0
  if (part === 'follows-l1') return 0
  return PQ_STAGES.indexOf(part) + 1
}

export function partLabel(part: PqPart, metric: PqMetric): string {
  if (part === 'not-applicable') return metric === 'consensus' ? 'Already PQ' : 'Not applicable'
  if (part === 'follows-l1') return 'Follows L1'
  return STAGE_LABELS[part]
}

export interface PqGroups {
  readonly noir: readonly PqChain[]
  readonly soon: readonly PqChain[]
  /** Every other chain PQ Tracker follows, furthest along first */
  readonly other: readonly PqChain[]
}

export function groupChains(data: PqData): PqGroups {
  const byId = new Map(data.chains.map(chain => [chain.id, chain]))
  const pick = (ids: readonly string[]) => ids.flatMap(id => byId.get(id) ?? [])
  const listed = new Set([...NOIR_CHAINS, ...COMING_SOON])
  const other = data.chains
    .filter(chain => !listed.has(chain.id))
    .sort(
      (a, b) =>
        stageStep(b.parts.accounts, 'accounts') - stageStep(a.parts.accounts, 'accounts') ||
        stageStep(b.parts.consensus, 'consensus') - stageStep(a.parts.consensus, 'consensus') ||
        a.name.localeCompare(b.name, 'en')
    )
  return { noir: pick(NOIR_CHAINS), soon: pick(COMING_SOON), other }
}

/** How many chains have their accounts at each stage, furthest along first */
export function accountStages(chains: readonly PqChain[]): { part: PqPart; count: number }[] {
  const counts = new Map<PqPart, number>()
  for (const chain of chains) {
    counts.set(chain.parts.accounts, (counts.get(chain.parts.accounts) ?? 0) + 1)
  }
  return [...counts]
    .map(([part, count]) => ({ part, count }))
    .sort((a, b) => stageStep(b.part, 'accounts') - stageStep(a.part, 'accounts'))
}

/** Noir's EVM chains grouped by where their accounts stand, furthest along first */
export function evmAccounts(data: PqData): { part: PqPart; chains: PqChain[] }[] {
  const groups = new Map<PqPart, PqChain[]>()
  for (const id of NOIR_EVM_CHAINS) {
    const chain = data.chains.find(candidate => candidate.id === id)
    if (chain) {
      groups.set(chain.parts.accounts, [...(groups.get(chain.parts.accounts) ?? []), chain])
    }
  }
  return [...groups]
    .map(([part, chains]) => ({ part, chains }))
    .sort((a, b) => stageStep(b.part, 'accounts') - stageStep(a.part, 'accounts'))
}

/**
 * The furthest stage any part of a chain has reached, as PQ Tracker's "highest stage": a part
 * with nothing to replace or one that follows Ethereum does not count
 */
export function furthestStage(chain: PqChain): PqStage {
  let best = 0
  for (const metric of PQ_METRICS) {
    const part = chain.parts[metric]
    if (part !== 'not-applicable' && part !== 'follows-l1') {
      best = Math.max(best, PQ_STAGES.indexOf(part))
    }
  }
  return PQ_STAGES[best]
}

/** Which chains the table shows */
export type PqScope = 'all' | 'noir' | 'soon'

/** Whether a chain matches a search: its name, symbol or a post-quantum scheme */
export function matchesPqSearch(chain: PqChain, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (needle === '') return true
  return [chain.name, chain.symbol, ...chain.schemes].some(value =>
    value.toLowerCase().includes(needle)
  )
}

/**
 * Scheme families for the table: 'ML-DSA-44' and 'ML-DSA-65' are both ML-DSA, 'SLH-DSA-SHA2-128s'
 * is SLH-DSA, 'UOV (OV-Ip)' is UOV. PQ Tracker's chain pages keep the parameter sets.
 */
export function schemeFamilies(schemes: readonly string[]): string[] {
  const families = schemes.map(scheme =>
    scheme
      .replace(/\s*\(.*\)$/, '')
      .replace(/-(SHA2|SHAKE)-\d+[sf]$/i, '')
      .replace(/-\d+$/, '')
  )
  return [...new Set(families)]
}

/**
 * Quantum-Safe ZEC in Noir: waiting for NU8; NU8 is live but no install channel has it yet; some
 * channels have it; every channel has it
 */
export type QuantumSafeZec = 'before-nu8' | 'switching-on' | 'rolling-out' | 'live'

/**
 * PQ Tracker and the RPC registry are read every fifteen minutes: copies older than this mean the
 * refresh has failed many times in a row, or the page is showing its saved snapshot. The same two
 * hours as the BN254 tab (STALE_AFTER_MS in dataset.ts).
 */
export const PQ_STALE_AFTER_MS = 2 * 60 * 60_000

/** When the tab's data was last read: the older of the stages and the Bonsai flags */
export function pqUpdatedAt(data: PqData, bonsai: BonsaiFlags): string {
  return Date.parse(bonsai.fetchedAt) < Date.parse(data.fetchedAt)
    ? bonsai.fetchedAt
    : data.fetchedAt
}

export function isPqStale(updatedAt: string, now: number): boolean {
  const time = Date.parse(updatedAt)
  return Number.isNaN(time) || now - time > PQ_STALE_AFTER_MS
}

export function quantumSafeZec(height: number | null, bonsai: BonsaiFlags | null): QuantumSafeZec {
  if (height === null || height < NU8_HEIGHT) return 'before-nu8'
  if (!bonsai || (!bonsai.chromeStore && !bonsai.nonStore)) return 'switching-on'
  return bonsai.chromeStore && bonsai.nonStore ? 'live' : 'rolling-out'
}
