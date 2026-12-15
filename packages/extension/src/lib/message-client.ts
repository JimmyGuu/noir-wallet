import { request } from '@/lib/runtime-request'
import { isRuntimeReply, runtimeReplyRecord } from '@/background/runtime/response'
import {
  nymPrewarmOrigins,
  parseNymRouteGroupSwitches,
  parseNymRouteSwitches,
  type NymRouting
} from '@/core/nym/private-broadcast-protocol'
import { parseZeroIndexerRuntimeOptions, type ZeroIndexerOptions } from '@/core/zcash/zero-indexer'
import type { Network } from '@/types'

function backgroundRecord(value: unknown): Record<string, unknown> | null {
  if (isRuntimeReply(value)) return runtimeReplyRecord(value)
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

export async function readZeroIndexerOptionsForWorker(
  network: Network
): Promise<ZeroIndexerOptions | null> {
  const result = backgroundRecord(
    await request({
      type: 'network/privacy',
      action: 'options',
      network
    })
  )
  if (!result) {
    throw new Error('Invalid privacy broadcast configuration response')
  }
  if (result.success !== true) {
    throw new Error('Privacy broadcast configuration is unavailable')
  }
  return parseZeroIndexerRuntimeOptions(result.options)
}

/** The offscreen document has no storage access and asks the background before each request. */
export async function readNymRoutingFromBackground(): Promise<NymRouting> {
  const result = backgroundRecord(
    await request({
      type: 'network/privacy',
      action: 'nym-enabled'
    })
  )
  if (!result) {
    throw new Error('Private broadcast preference is unavailable')
  }
  const routes = parseNymRouteSwitches(result.routes)
  const groups = parseNymRouteGroupSwitches(result.groups)
  if (result.success !== true || typeof result.enabled !== 'boolean' || !routes || !groups) {
    throw new Error('Private broadcast preference is unavailable')
  }
  return { enabled: result.enabled, routes, groups }
}

/** Destinations to prove before a broadcast, as the background resolves them; empty while off. */
export async function readNymPrewarmOriginsFromBackground(): Promise<string[]> {
  const result = backgroundRecord(await request({ type: 'network/privacy', action: 'prewarm' }))
  if (!result) {
    throw new Error('Private broadcast destinations are unavailable')
  }
  if (result.success !== true || !Array.isArray(result.origins)) {
    throw new Error('Private broadcast destinations are unavailable')
  }
  return nymPrewarmOrigins(result.origins)
}
