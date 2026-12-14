import type { ChainFeatureFlagValue } from '@/config/multichain-feature-flags'
import type { ChainFamily } from '@/core/chains/registry/capabilities'
import type { PortfolioSourceSnapshot } from '@/core/portfolio'

export type ChainModuleFamily = Exclude<ChainFamily, 'tron'>

export type ChainDappNamespace = 'bitcoin' | 'evm' | 'near' | 'solana'

export interface ChainHostPorts {
  readonly [name: string]: unknown
}

export interface ChainWalletRouteSpec {
  readonly action: string
  readonly parsed?: boolean
  readonly keepPayloadAction?: boolean
  readonly restoreActionFrom?: string
}

export type ChainWalletHandler = (
  message: unknown,
  sender?: unknown,
  sendResponse?: (response?: unknown) => void
) => unknown

export interface ChainWalletHandlers {
  readonly [action: string]: ChainWalletHandler | undefined
}

export interface ChainDappRequest {
  readonly method: string
  readonly params?: unknown
}

export interface ChainDappHandler {
  request(request: ChainDappRequest, origin: string, tab?: unknown): Promise<unknown>
}

export interface ChainMonitor {
  init(): Promise<unknown>
  handleAlarm(): Promise<unknown>
}

export interface ChainPortfolioContributor<TRead = unknown> {
  readSource(input: TRead): PortfolioSourceSnapshot
}

export interface ChainActivityContributor {
  readonly [name: string]: unknown
}

export interface ChainModule<
  F extends ChainModuleFamily = ChainModuleFamily,
  TAttest extends readonly unknown[] = readonly unknown[],
  TPortfolioRead = unknown,
  TChainTip extends readonly unknown[] = readonly unknown[],
  TZeroIndexerProbe extends readonly unknown[] = readonly unknown[]
> {
  readonly family: F
  readonly featureFlag: ChainFeatureFlagValue
  readonly endpoint?: {
    attest(...input: TAttest): Promise<void>
  }
  readonly portfolio?: ChainPortfolioContributor<TPortfolioRead>
  readonly chainTip?: {
    read(...input: TChainTip): Promise<number>
  }
  readonly zeroIndexer?: {
    probe(...input: TZeroIndexerProbe): Promise<number>
  }
  readonly activity?: ChainActivityContributor
  readonly monitor?: {
    readonly alarm: string
    create(ports: ChainHostPorts): ChainMonitor
  }
  readonly wallet?: {
    readonly routes: readonly ChainWalletRouteSpec[]
    create(ports: ChainHostPorts): ChainWalletHandlers
  }
  readonly dapp?: {
    readonly namespace: ChainDappNamespace
    readonly approvalActions: readonly string[]
    providerError(code: number, message: string): Error
    create(ports: ChainHostPorts): ChainDappHandler
  }
}
