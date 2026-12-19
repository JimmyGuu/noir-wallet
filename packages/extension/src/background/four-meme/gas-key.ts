import { sha256 } from '@noble/hashes/sha256'
import { bytesToHex } from '@/lib/bytes'
import type { FourMemeDirection } from './store'

/** Gas Station idempotency keys must stay within 64 characters. */
export async function fourMemeGasIdempotencyKey(
  direction: FourMemeDirection,
  referenceId: string
): Promise<string> {
  const digest = bytesToHex(sha256(new TextEncoder().encode(referenceId))).slice(0, 32)
  return `${direction === 'unshield' ? 'fu' : 'fm'}:${digest}`
}
