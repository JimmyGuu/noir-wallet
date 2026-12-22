import { isAddress, zeroAddress } from 'viem'
import { parseNearAccountId } from '@/core/chains/near'
import { parseSolanaPublicKey } from '@/core/chains/solana'

/** Normalize a typed withdrawal destination for the selected chain family. */
export function normalizeGasStationWithdrawDestination(family: string, address: string): string {
  const value = address.trim()
  return family === 'evm' || family === 'near' ? value.toLowerCase() : value
}

/** Return a field error when the typed destination is not valid for the selected family. */
export function gasStationWithdrawDestinationError(
  family: string | undefined,
  address: string
): string | null {
  const value = address.trim()
  if (!value) return null
  if (family === 'evm') {
    const normalized = value.toLowerCase()
    return isAddress(normalized) && normalized !== zeroAddress ? null : 'Enter a valid EVM address'
  }
  if (family === 'solana') {
    try {
      parseSolanaPublicKey(value)
      return null
    } catch {
      return 'Enter a valid Solana address'
    }
  }
  if (family === 'near') {
    try {
      parseNearAccountId(value.toLowerCase())
      return null
    } catch {
      return 'Enter a valid NEAR account ID'
    }
  }
  return 'Select a withdrawal network'
}
