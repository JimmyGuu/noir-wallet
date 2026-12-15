import { CHAIN_CONFIGS } from '@/config/chains'
import type { ChainFeatureFlagValue } from '@/config/multichain-feature-flags'

const familyFeatureFlags = new Map<string, ChainFeatureFlagValue>()
for (const chain of CHAIN_CONFIGS) {
  familyFeatureFlags.set(chain.family, chain.featureFlag)
  for (const alias of chain.aliases) familyFeatureFlags.set(alias, chain.featureFlag)
}

export interface EvmFeatureRuntimePolicy {
  readonly newOperationsEnabled: boolean
  readonly transactionRecoveryEnabled: true
}

export function resolveEvmFeatureRuntimePolicy(
  enabledFlags: readonly ChainFeatureFlagValue[]
): EvmFeatureRuntimePolicy {
  return Object.freeze({
    newOperationsEnabled: isNewWalletFamilyEnabled('evm', enabledFlags),
    transactionRecoveryEnabled: true
  })
}

export interface BitcoinFeatureRuntimePolicy {
  readonly newOperationsEnabled: boolean
  readonly transactionRecoveryEnabled: true
}

export function resolveBitcoinFeatureRuntimePolicy(
  enabledFlags: readonly ChainFeatureFlagValue[]
): BitcoinFeatureRuntimePolicy {
  return Object.freeze({
    newOperationsEnabled: isNewWalletFamilyEnabled('bitcoin', enabledFlags),
    transactionRecoveryEnabled: true
  })
}

export interface SolanaFeatureRuntimePolicy {
  readonly newOperationsEnabled: boolean
}

export function resolveSolanaFeatureRuntimePolicy(
  enabledFlags: readonly ChainFeatureFlagValue[]
): SolanaFeatureRuntimePolicy {
  return Object.freeze({
    newOperationsEnabled: isNewWalletFamilyEnabled('solana', enabledFlags)
  })
}

export interface NearFeatureRuntimePolicy {
  readonly newOperationsEnabled: boolean
}

export function resolveNearFeatureRuntimePolicy(
  enabledFlags: readonly ChainFeatureFlagValue[]
): NearFeatureRuntimePolicy {
  return Object.freeze({
    newOperationsEnabled: isNewWalletFamilyEnabled('near', enabledFlags)
  })
}

export function isNewWalletFamilyEnabled(
  family: string,
  enabledFlags: readonly ChainFeatureFlagValue[]
): boolean {
  const flag = familyFeatureFlags.get(family)
  return flag !== undefined && enabledFlags.includes(flag)
}

export function areNewHardwareWalletFamiliesEnabled(
  families: readonly string[],
  enabledFlags: readonly ChainFeatureFlagValue[]
): boolean {
  return (
    families.length > 0 && families.every(family => isNewWalletFamilyEnabled(family, enabledFlags))
  )
}
