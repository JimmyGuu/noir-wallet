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
  PQ_STAGES,
  type BonsaiFlags,
  type PqChain,
  type PqData,
  type PqPart,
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

const PARTS: ReadonlySet<string> = new Set<PqPart>([...PQ_STAGES, 'not-applicable', 'follows-l1'])
/** Longer text from a source is cut, so a stray paragraph cannot stretch the table */
const MAX_TEXT = 120

export type PqSide = 'accounts' | 'consensus'

/** A stage checked against a primary source and found out of date on PQ Tracker */
export interface PqOverride {
  /** PQ Tracker's chain id */
  readonly chain: string
  readonly part: PqSide
  readonly stage: PqPart
  /** The primary source that shows the stage */
  readonly source: string
  /** When it was checked, YYYY-MM-DD */
  readonly checked: string
}

/** Empty while PQ Tracker agrees with the primary sources we check */
export const PQ_OVERRIDES: readonly PqOverride[] = []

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

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.replace(/\s+/g, ' ').trim()
  if (trimmed === '') return null
  return trimmed.length > MAX_TEXT ? `${trimmed.slice(0, MAX_TEXT - 1).trimEnd()}…` : trimmed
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
  const accounts = trackerStage(value.components.accounts)
  const consensus = trackerStage(value.components.consensus)
  if (
    typeof id !== 'string' ||
    !/^[a-z0-9-]+$/.test(id) ||
    !name ||
    !symbol ||
    (value.layer !== 'l1' && value.layer !== 'l2') ||
    !isDay(value.lastVerified) ||
    !accounts ||
    !consensus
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
    accounts,
    consensus,
    schemes,
    next: {
      label: label === 'None' ? null : label,
      date: date && /^next, no date set$/i.test(date) ? 'No date set' : date
    },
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
      !isPart(chain.accounts) ||
      !isPart(chain.consensus) ||
      !Array.isArray(chain.schemes) ||
      !chain.schemes.every(scheme => typeof scheme === 'string') ||
      !isRecord(chain.next) ||
      (chain.next.label !== null && typeof chain.next.label !== 'string') ||
      (chain.next.date !== null && typeof chain.next.date !== 'string') ||
      !isDay(chain.checked)
    ) {
      return null
    }
    chains.push({
      id: chain.id,
      name: chain.name,
      symbol: chain.symbol,
      layer: chain.layer,
      accounts: chain.accounts,
      consensus: chain.consensus,
      schemes: chain.schemes as string[],
      next: { label: chain.next.label, date: chain.next.date },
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
      if (override.chain === chain.id && next[override.part] !== override.stage) {
        next = { ...next, [override.part]: override.stage }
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
export function stageStep(part: PqPart, side: PqSide): number {
  if (part === 'not-applicable') return side === 'consensus' ? PQ_STAGES.length : 0
  if (part === 'follows-l1') return 0
  return PQ_STAGES.indexOf(part) + 1
}

export function partLabel(part: PqPart, side: PqSide): string {
  if (part === 'not-applicable') return side === 'consensus' ? 'Already PQ' : 'Not applicable'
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
        stageStep(b.accounts, 'accounts') - stageStep(a.accounts, 'accounts') ||
        stageStep(b.consensus, 'consensus') - stageStep(a.consensus, 'consensus') ||
        a.name.localeCompare(b.name, 'en')
    )
  return { noir: pick(NOIR_CHAINS), soon: pick(COMING_SOON), other }
}

/** How many chains have their accounts at each stage, furthest along first */
export function accountStages(chains: readonly PqChain[]): { part: PqPart; count: number }[] {
  const counts = new Map<PqPart, number>()
  for (const chain of chains) counts.set(chain.accounts, (counts.get(chain.accounts) ?? 0) + 1)
  return [...counts]
    .map(([part, count]) => ({ part, count }))
    .sort((a, b) => stageStep(b.part, 'accounts') - stageStep(a.part, 'accounts'))
}

/** Noir's EVM chains grouped by where their accounts stand, furthest along first */
export function evmAccounts(data: PqData): { part: PqPart; chains: PqChain[] }[] {
  const groups = new Map<PqPart, PqChain[]>()
  for (const id of NOIR_EVM_CHAINS) {
    const chain = data.chains.find(candidate => candidate.id === id)
    if (chain) groups.set(chain.accounts, [...(groups.get(chain.accounts) ?? []), chain])
  }
  return [...groups]
    .map(([part, chains]) => ({ part, chains }))
    .sort((a, b) => stageStep(b.part, 'accounts') - stageStep(a.part, 'accounts'))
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

export function quantumSafeZec(height: number | null, bonsai: BonsaiFlags | null): QuantumSafeZec {
  if (height === null || height < NU8_HEIGHT) return 'before-nu8'
  if (!bonsai || (!bonsai.chromeStore && !bonsai.nonStore)) return 'switching-on'
  return bonsai.chromeStore && bonsai.nonStore ? 'live' : 'rolling-out'
}
