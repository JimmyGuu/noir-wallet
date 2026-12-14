/**
 * Noir Wallet providers injected into the page. Page requests are forwarded
 * across the isolated content-script bridge; secrets never enter this realm.
 */

import {
  createProviderHost,
  type ProviderHost,
  type ProviderRequestArguments
} from './providers/host'
import { INJECTED_CHAIN_PROVIDERS } from './providers/registry'
import type { BitcoinProvider } from './providers/bitcoin'
import type { EthereumProvider } from './providers/evm'
import type { NearProvider } from './providers/near'
import type { SolanaProvider } from './providers/solana'
import type { ChainProvider } from './providers/zcash'

interface MultichainProvider {
  request: (args: ProviderRequestArguments) => Promise<unknown>
  createSession: (params: Readonly<Record<string, unknown>>) => Promise<unknown>
  getSession: () => Promise<unknown>
  getTokenList: () => Promise<unknown>
  openTokenManager: () => Promise<null>
  invokeMethod: (params: Readonly<Record<string, unknown>>) => Promise<unknown>
  revokeSession: () => Promise<null>
  on: (event: 'wallet_sessionChanged', handler: (data: unknown) => void) => MultichainProvider
  removeListener: (
    event: 'wallet_sessionChanged',
    handler: (data: unknown) => void
  ) => MultichainProvider
}

interface NoirWalletProvider {
  readonly isNoirWallet: true
  readonly version: string
  readonly request: (args: ProviderRequestArguments) => Promise<unknown>
  readonly multichain: MultichainProvider
  readonly zcash: ChainProvider
  readonly ethereum?: EthereumProvider
  readonly bitcoin?: BitcoinProvider
  readonly solana?: SolanaProvider
  readonly near?: NearProvider
  readonly shield: {
    readonly request: (args: ProviderRequestArguments) => Promise<unknown>
  }
}

function createMultichainProvider(host: ProviderHost): MultichainProvider {
  const provider: MultichainProvider = {
    request: args => host.request('multichain', args),
    createSession: params => host.request('multichain', { method: 'wallet_createSession', params }),
    getSession: () => host.request('multichain', { method: 'wallet_getSession' }),
    getTokenList: () => host.request('multichain', { method: 'wallet_getTokenList' }),
    openTokenManager: () =>
      host.request('multichain', { method: 'wallet_openTokenManager' }) as Promise<null>,
    invokeMethod: params => host.request('multichain', { method: 'wallet_invokeMethod', params }),
    revokeSession: () =>
      host.request('multichain', { method: 'wallet_revokeSession' }) as Promise<null>,
    on(event, handler) {
      host.on('multichain', event, handler)
      return provider
    },
    removeListener(event, handler) {
      host.off('multichain', event, handler)
      return provider
    }
  }
  return Object.freeze(provider)
}

const host = createProviderHost()
const enabledChainFeatureFlags = import.meta.env.NOIR_ENABLED_CHAIN_FEATURE_FLAGS
const createdProviders = new Map<string, unknown>()

for (const descriptor of INJECTED_CHAIN_PROVIDERS) {
  if (
    descriptor.featureFlag !== null &&
    !enabledChainFeatureFlags.includes(descriptor.featureFlag)
  ) {
    continue
  }
  createdProviders.set(descriptor.chainId, descriptor.create(host))
}

const multichainProvider = createMultichainProvider(host)
const zcashProvider = createdProviders.get('zcash') as ChainProvider
const ethereumProvider = createdProviders.get('evm') as EthereumProvider | undefined
const bitcoinProvider = createdProviders.get('bitcoin') as BitcoinProvider | undefined
const solanaProvider = createdProviders.get('solana') as SolanaProvider | undefined
const nearProvider = createdProviders.get('near') as NearProvider | undefined
const noirWalletProvider: NoirWalletProvider = Object.freeze({
  isNoirWallet: true,
  version: host.appVersion,
  request: (args: ProviderRequestArguments) => multichainProvider.request(args),
  multichain: multichainProvider,
  zcash: zcashProvider,
  ...(ethereumProvider ? { ethereum: ethereumProvider } : {}),
  ...(bitcoinProvider ? { bitcoin: bitcoinProvider } : {}),
  ...(solanaProvider ? { solana: solanaProvider } : {}),
  ...(nearProvider ? { near: nearProvider } : {}),
  shield: Object.freeze({
    request: (args: ProviderRequestArguments) => host.request('shield', args)
  })
})

window.addEventListener('message', event => {
  if (event.source !== window) return
  if (event.data?.target !== 'noir-provider') return
  if (event.data?.type !== 'NOIR_EVENT') return
  const chainId = event.data.chainId
  if (typeof event.data.eventName !== 'string') return
  const descriptor = INJECTED_CHAIN_PROVIDERS.find(item => item.chainId === chainId)
  if (!descriptor && chainId !== 'multichain') return
  if (descriptor?.handleEvent) {
    const provider = createdProviders.get(descriptor.chainId)
    if (provider) descriptor.handleEvent(provider, event.data.eventName, event.data.data)
    return
  }
  host.emit(chainId, event.data.eventName, event.data.data)
})

Object.defineProperty(window, 'noirwallet', {
  value: noirWalletProvider,
  writable: false,
  configurable: false,
  enumerable: true
})

const walletRegistrations = [
  ...INJECTED_CHAIN_PROVIDERS.filter(
    descriptor =>
      descriptor.registerWalletStandard &&
      !descriptor.registerLast &&
      createdProviders.has(descriptor.chainId)
  ),
  ...INJECTED_CHAIN_PROVIDERS.filter(
    descriptor =>
      descriptor.registerWalletStandard &&
      descriptor.registerLast &&
      createdProviders.has(descriptor.chainId)
  )
]
for (const descriptor of walletRegistrations) {
  descriptor.registerWalletStandard?.(createdProviders.get(descriptor.chainId), host)
}

window.dispatchEvent(new Event('noirwallet#initialized'))
