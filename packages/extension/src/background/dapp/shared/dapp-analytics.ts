import { formatUnits } from 'viem'
import {
  emitDAppEvent,
  observeDAppRequest,
  type DAppAnalyticsChain,
  type DAppAnalyticsSink
} from '../../../lib/analytics/dapp-request'

export type { DAppAnalyticsChain, DAppAnalyticsSink }
export { emitDAppEvent, observeDAppRequest }

export function formatKnownAssetAmount(raw: string, decimals: number): string | undefined {
  if (
    !/^(?:0|[1-9][0-9]*)$/.test(raw) ||
    !Number.isInteger(decimals) ||
    decimals < 0 ||
    decimals > 36
  ) {
    return undefined
  }
  return formatUnits(BigInt(raw), decimals)
}

export function isErc20ApprovalCall(valueRaw: string, calldata: string): boolean {
  return valueRaw === '0' && /^0x095ea7b30{24}[0-9a-f]{40}[0-9a-f]{64}$/.test(calldata)
}
