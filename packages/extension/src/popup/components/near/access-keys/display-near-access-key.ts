import { parseNearAnyPublicKey } from '@/core/chains/near/keys/public-key'

const FULL_KEY_BODY_LIMIT = 90

/**
 * Shortens a key body that exceeds `maxBodyLength`.
 * The default keeps the access-key card's current output.
 * A smaller limit uses the activity-row form: scheme, two body characters, an ellipsis, and five.
 */
export function displayNearAccessKey(value: string, maxBodyLength = FULL_KEY_BODY_LIMIT): string {
  if (maxBodyLength >= FULL_KEY_BODY_LIMIT && value.startsWith('ml-dsa-65:')) {
    try {
      const parsed = parseNearAnyPublicKey(value)
      if (parsed.scheme === 'ml-dsa-65') return parsed.publicKeyHash
    } catch {
      // A value that is not a real public key keeps the length cap below.
    }
  }
  const splitAt = value.indexOf(':')
  const body = splitAt >= 0 ? value.slice(splitAt + 1) : value
  if (body.length <= maxBodyLength) return value
  const prefix = splitAt >= 0 ? value.slice(0, splitAt + 1) : ''
  if (maxBodyLength < FULL_KEY_BODY_LIMIT) {
    return `${prefix}${body.slice(0, 2)}...${body.slice(-5)}`
  }
  return `${prefix}${body.slice(0, 4)}...${body.slice(-2)}`
}
