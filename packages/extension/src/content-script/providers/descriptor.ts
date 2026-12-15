import type { ProviderHost } from './host'

export interface InjectedChainProvider {
  readonly chainId: 'zcash' | 'evm' | 'bitcoin' | 'solana' | 'near'
  readonly featureFlag: `chain.${string}` | null
  readonly displayName: string
  readonly create: (host: ProviderHost) => unknown
  readonly registerWalletStandard?: (provider: unknown, host: ProviderHost) => void
  readonly registerLast?: boolean
  readonly handleEvent?: (provider: unknown, eventName: string, data: unknown) => void
}
