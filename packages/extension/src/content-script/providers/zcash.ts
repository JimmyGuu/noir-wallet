import type { InjectedChainProvider } from './descriptor'
import type { ProviderHost, ProviderListener, ProviderRequestArguments } from './host'

export interface ChainProvider {
  request: (args: ProviderRequestArguments) => Promise<unknown>
  on: (event: string, handler: ProviderListener) => ChainProvider
  removeListener: (event: string, handler: ProviderListener) => ChainProvider
  disconnect: () => Promise<void>
}

function createZcashProvider(host: ProviderHost): ChainProvider {
  const provider: ChainProvider = {
    request: args => host.request('zcash', args),
    on(event, handler) {
      host.on('zcash', event, handler)
      return provider
    },
    removeListener(event, handler) {
      host.off('zcash', event, handler)
      return provider
    },
    async disconnect() {
      await host.request('zcash', { method: 'zcash_disconnect', params: [] })
    }
  }
  return Object.freeze(provider)
}

export const zcashInjectedProvider: InjectedChainProvider = {
  chainId: 'zcash',
  featureFlag: null,
  displayName: 'Zcash',
  create: createZcashProvider
}
