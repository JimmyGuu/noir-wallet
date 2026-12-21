/**
 * The post-quantum tab's whole market: the chains in Noir or coming to it, with the others we
 * check. Free of browser, React and Vite globals.
 */
import { PQ_CHAINS, isAhead, type PqChain } from './pq-notes'
import { OTHER_PQ, type OtherChain } from './pq-others'
import { PQ_STEPS, byValue, type PqStatus } from './pq-status'

export type MarketChain = PqChain | OtherChain

/** In Noir or coming to it: these have full notes, the others a short text */
export function isNoirChain(chain: MarketChain): chain is PqChain {
  return 'meaning' in chain
}

export const PQ_MARKET: readonly MarketChain[] = [...PQ_CHAINS, ...OTHER_PQ].sort(byValue)

export interface MarketGroup {
  readonly status: PqStatus
  /** Noir's chains first, so that the board never hides them */
  readonly chains: readonly MarketChain[]
}

/** The market by step, furthest along first */
export const MARKET_GROUPS: readonly MarketGroup[] = [...PQ_STEPS]
  .reverse()
  .concat('none')
  .map(status => {
    const chains = PQ_MARKET.filter(chain => chain.status === status)
    return {
      status,
      chains: [...chains.filter(isNoirChain), ...chains.filter(chain => !isNoirChain(chain))]
    }
  })

/** What a chain does next, for the list: the step marked `main`, or the first still ahead */
export function listStep(
  chain: MarketChain,
  now: number
): { readonly title: string; readonly when: string } | null {
  if (!isNoirChain(chain)) return chain.step ?? null
  const ahead = chain.ahead.filter(item => isAhead(item, now))
  return ahead.find(item => item.main) ?? ahead[0] ?? null
}
