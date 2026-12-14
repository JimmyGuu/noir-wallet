import { DEFAULT_EXPIRY_DELTA_BLOCKS } from '@/config/fee'

/** Next block plus the ZIP-317 expiry delta, or undefined when the tip is unavailable. */
export async function computeExpiryHeight(
  getTip: () => Promise<number>
): Promise<number | undefined> {
  try {
    const tip = await getTip()
    if (!Number.isSafeInteger(tip) || tip <= 0) return undefined
    return tip + 1 + DEFAULT_EXPIRY_DELTA_BLOCKS
  } catch {
    return undefined
  }
}
