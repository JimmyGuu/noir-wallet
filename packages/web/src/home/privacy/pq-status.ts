/**
 * The post-quantum tab's plain-language model: PQ Tracker's stages (pq.ts) folded into the four
 * steps a wallet user needs, by one question: can you move your coins to a quantum-safe key on the
 * live network? Free of browser, React and Vite globals, like the rest of privacy/.
 */
import { COMING_SOON, NOIR_CHAINS, partLabel } from './pq'
import type { PqChain, PqMetric, PqPart } from './types'

export type PqStatus = 'available' | 'testing' | 'planned' | 'research'

/** Furthest along first, as the market board lists them */
export const PQ_STATUSES: readonly PqStatus[] = ['available', 'testing', 'planned', 'research']
/** The steps in the order a chain takes them */
export const PQ_STEPS: readonly PqStatus[] = ['research', 'planned', 'testing', 'available']

export const STATUS_LABELS: Readonly<Record<PqStatus, string>> = {
  research: 'Researching',
  planned: 'Planned',
  testing: 'Testing',
  available: 'Available'
}

export const STATUS_HINTS: Readonly<Record<PqStatus, string>> = {
  research: 'studying options',
  planned: 'written proposal',
  testing: 'on test networks',
  available: 'opt in on the live network'
}

/** The status of one part of a chain; null when there is nothing to upgrade there */
export function partStatus(part: PqPart): PqStatus | null {
  switch (part) {
    case 'default':
    case 'mainnet':
      return 'available'
    case 'public-testnet':
    case 'devnet':
      return 'testing'
    case 'draft-spec':
      return 'planned'
    case 'research':
      return 'research'
    default:
      return null
  }
}

/**
 * Chains whose accounts go quantum-safe through smart accounts that call new signature checks. PQ
 * Tracker counts those checks under apps, so a devnet that runs them shows here as Testing, as
 * BNB Chain's does. It takes PQ Tracker's own accounts stage to reach Available.
 */
export const SMART_ACCOUNT_CHAINS: readonly string[] = ['polygon']

/** Whether a chain's status comes from its apps stage rather than its accounts stage */
export function usesAppsStage(chain: PqChain): boolean {
  const accounts = partStatus(chain.parts.accounts)
  return (
    SMART_ACCOUNT_CHAINS.includes(chain.id) &&
    (accounts === 'research' || accounts === 'planned') &&
    ['testing', 'available'].includes(partStatus(chain.parts.apps) ?? '')
  )
}

export function chainStatus(chain: PqChain): PqStatus {
  if (usesAppsStage(chain)) return 'testing'
  return partStatus(chain.parts.accounts) ?? 'research'
}

/** How many steps are filled, 1 to 4 */
export function statusStep(status: PqStatus): number {
  return PQ_STEPS.indexOf(status) + 1
}

export type PqGroup = 'noir' | 'soon' | 'market'

export function chainGroup(chain: PqChain): PqGroup {
  if (NOIR_CHAINS.includes(chain.id)) return 'noir'
  return COMING_SOON.includes(chain.id) ? 'soon' : 'market'
}

/** Short names for chains whose full ones crowd a row */
const SHORT_NAMES: Readonly<Record<string, string>> = { 'bnb-chain': 'BNB Chain' }

export function chainName(chain: PqChain): string {
  return SHORT_NAMES[chain.id] ?? chain.name
}

export interface StatusGroup {
  readonly status: PqStatus
  /** Noir's chains and those coming first, then by name */
  readonly chains: readonly PqChain[]
}

export function statusGroups(chains: readonly PqChain[]): StatusGroup[] {
  return PQ_STATUSES.map(status => ({
    status,
    chains: chains
      .filter(chain => chainStatus(chain) === status)
      .sort(
        (a, b) =>
          Number(chainGroup(a) === 'market') - Number(chainGroup(b) === 'market') ||
          chainName(a).localeCompare(chainName(b), 'en')
      )
  }))
}

/** Every chain, furthest along first, then by name: the full list and the panel's order */
export function byStatus(chains: readonly PqChain[]): PqChain[] {
  return [...chains].sort(
    (a, b) =>
      statusStep(chainStatus(b)) - statusStep(chainStatus(a)) ||
      chainName(a).localeCompare(chainName(b), 'en')
  )
}

/** The eight parts in plain words, each with what it covers */
export const PART_NOTES: Readonly<Record<PqMetric, readonly [name: string, what: string]>> = {
  accounts: ['Account signing', 'How you approve payments'],
  consensus: ['Network consensus', 'How validators agree on blocks'],
  legacy: ['Existing keys', 'Moving older accounts over'],
  apps: ['Apps', 'Apps checking quantum-safe signatures'],
  data: ['Data', 'How network data is published'],
  proofs: ['Proofs', 'Zero-knowledge and validity proofs'],
  bridges: ['Bridges', 'Moving assets between networks'],
  network: ['Network connections', 'Links between network computers']
}

const PART_WORDS: Readonly<Partial<Record<PqPart, string>>> = {
  'draft-spec': 'Draft proposal',
  devnet: 'Developer tests',
  mainnet: 'Opt-in on mainnet'
}

export function partWords(part: PqPart, metric: PqMetric): string {
  return PART_WORDS[part] ?? partLabel(part, metric)
}

const PANEL_HASH = '#chain-'

export function chainHash(id: string): string {
  return `${PANEL_HASH}${id}`
}

/** The chain an address opens the panel for (#chain-zcash), or null */
export function chainFromHash(hash: string): string | null {
  const id = hash.startsWith(PANEL_HASH) ? hash.slice(PANEL_HASH.length) : ''
  return /^[a-z0-9-]+$/.test(id) ? id : null
}
