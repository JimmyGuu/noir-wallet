import type { InjectedChainProvider } from './descriptor'
import type { ProviderHost, ProviderListener, ProviderRequestArguments } from './host'

export interface EthereumProvider {
  readonly isNoirWallet: true
  readonly selectedAddress: string | null
  readonly chainId: string | null
  request: (args: ProviderRequestArguments) => Promise<unknown>
  on: (event: string, handler: ProviderListener) => EthereumProvider
  removeListener: (event: string, handler: ProviderListener) => EthereumProvider
  isConnected: () => boolean
}

interface EarlyEthereumProviderRegistration {
  readonly provider: EthereumProvider
  readonly attach: (provider: EthereumProvider) => void
}

let handleEvmProviderEvent: ((eventName: string, data: unknown) => void) | null = null

function readEarlyEthereumProvider(): EarlyEthereumProviderRegistration | undefined {
  return (window as Window & { __noirEarlyEvmProvider?: EarlyEthereumProviderRegistration })
    .__noirEarlyEvmProvider
}

function createEvmProvider(host: ProviderHost): EthereumProvider {
  let accounts: readonly string[] = []
  let accountsRevision = 0
  let chainId: string | null = null
  let chainRevision = 0
  let connected = false

  const updateAccounts = (nextAccounts: readonly string[], authoritative = false) => {
    const changed =
      nextAccounts.length !== accounts.length ||
      nextAccounts.some((address, index) => address !== accounts[index])
    if (authoritative || changed) accountsRevision += 1
    if (!changed) return
    accounts = [...nextAccounts]
    host.emit('evm', 'accountsChanged', [...accounts])
  }

  const updateChain = (nextChainId: string, notify: boolean) => {
    if (chainId === nextChainId) return
    chainId = nextChainId
    chainRevision += 1
    if (notify) host.emit('evm', 'chainChanged', chainId)
  }

  const markConnected = (nextChainId: string) => {
    const wasConnected = connected
    connected = true
    updateChain(nextChainId, wasConnected && chainId !== null)
    if (!wasConnected) {
      host.emit('evm', 'connect', Object.freeze({ chainId: nextChainId }))
    }
  }

  const provider: EthereumProvider = {
    isNoirWallet: true,
    get selectedAddress() {
      return accounts[0] ?? null
    },
    get chainId() {
      return chainId
    },
    async request(args) {
      const requestChainRevision = chainRevision
      const requestAccountsRevision = accountsRevision
      const result = await host.request('evm', args)
      if (args.method === 'eth_chainId' && typeof result === 'string') {
        if (requestChainRevision !== chainRevision) return chainId ?? result
        markConnected(result.toLowerCase())
        return chainId
      }
      if (
        (args.method === 'wallet_switchEthereumChain' ||
          args.method === 'wallet_addEthereumChain') &&
        requestChainRevision === chainRevision
      ) {
        await provider.request({ method: 'eth_chainId' }).catch(() => {})
      }
      if (args.method === 'eth_accounts' || args.method === 'eth_requestAccounts') {
        if (requestAccountsRevision !== accountsRevision) return [...accounts]
        if (Array.isArray(result) && result.every(address => typeof address === 'string')) {
          updateAccounts(result)
        }
      }
      if (
        args.method === 'wallet_revokePermissions' &&
        requestAccountsRevision === accountsRevision
      ) {
        updateAccounts([], true)
      }
      return result
    },
    on(event, handler) {
      host.on('evm', event, handler)
      return provider
    },
    removeListener(event, handler) {
      host.off('evm', event, handler)
      return provider
    },
    isConnected: () => connected
  }

  const handleEvent = (eventName: string, value: unknown) => {
    if (eventName === 'accountsChanged') {
      if (Array.isArray(value) && value.every(address => typeof address === 'string')) {
        updateAccounts(value, true)
      }
      return
    }
    if (eventName === 'chainChanged') {
      if (typeof value === 'string') updateChain(value.toLowerCase(), true)
      return
    }
    if (eventName === 'disconnect') {
      connected = false
      chainRevision += 1
      updateAccounts([], true)
    }
    if (
      eventName === 'connect' &&
      value &&
      typeof value === 'object' &&
      'chainId' in value &&
      typeof value.chainId === 'string'
    ) {
      markConnected(value.chainId.toLowerCase())
      return
    }
    host.emit('evm', eventName, value)
  }

  const frozen = Object.freeze(provider)
  queueMicrotask(() => {
    void frozen.request({ method: 'eth_chainId' }).catch(() => {})
    void frozen.request({ method: 'eth_accounts' }).catch(() => {})
  })
  handleEvmProviderEvent = handleEvent
  const early = readEarlyEthereumProvider()
  if (early) early.attach(frozen)
  return early?.provider ?? frozen
}

function registerEvmProvider(provider: unknown, host: ProviderHost): void {
  if (readEarlyEthereumProvider()) return
  const ethereumProvider = provider as EthereumProvider
  if (!('ethereum' in window) || window.ethereum === undefined) {
    Object.defineProperty(window, 'ethereum', {
      value: ethereumProvider,
      writable: true,
      configurable: true,
      enumerable: true
    })
  }
  const providerInfo = Object.freeze({
    uuid: crypto.randomUUID(),
    name: host.providerName,
    icon: host.providerIcon,
    rdns: host.rdns
  })
  const providerDetail = Object.freeze({ info: providerInfo, provider: ethereumProvider })
  // MAIN-world script ordering can vary between extensions. Let a later bootstrap
  // reuse this provider and UUID rather than announcing a second Noir instance.
  Object.defineProperty(window, '__noirFallbackEvmProvider', {
    value: providerDetail,
    configurable: false
  })
  const announceProvider = () => {
    window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: providerDetail }))
  }
  window.addEventListener('eip6963:requestProvider', announceProvider)
  announceProvider()
}

function handleEvmEvent(_provider: unknown, eventName: string, data: unknown): void {
  handleEvmProviderEvent?.(eventName, data)
}

export const evmInjectedProvider: InjectedChainProvider = {
  chainId: 'evm',
  featureFlag: 'chain.evm',
  displayName: 'EVM',
  create: createEvmProvider,
  registerWalletStandard: registerEvmProvider,
  registerLast: true,
  handleEvent: handleEvmEvent
}
