import type { InjectedChainProvider } from './descriptor'
import type { ProviderHost, ProviderListener, ProviderRequestArguments } from './host'

export interface BitcoinProvider {
  request: (args: ProviderRequestArguments) => Promise<unknown>
  connect: () => Promise<{ readonly address: string; readonly publicKey: string }>
  requestAccounts: () => Promise<readonly string[]>
  getAccounts: () => Promise<readonly string[]>
  getNetwork: () => Promise<'livenet' | 'testnet'>
  getChain: () => Promise<Readonly<Record<string, unknown>>>
  getPublicKey: () => Promise<string>
  getBalance: () => Promise<{
    readonly confirmed: number
    readonly unconfirmed: number
    readonly total: number
  }>
  sendBitcoin: (
    recipient: string,
    satoshis: number,
    options?: { readonly feeRate?: number }
  ) => Promise<string>
  signMessage: (message: string, type?: 'bip322-simple') => Promise<string>
  signPsbt: (psbtHex: string, options?: { readonly autoFinalized?: boolean }) => Promise<string>
  signPsbts: (
    psbtHexes: readonly string[],
    options?: readonly ({ readonly autoFinalized?: boolean } | undefined)[]
  ) => Promise<readonly string[]>
  pushPsbt: (psbtHex: string) => Promise<string>
  pushTx: (options: { readonly rawtx: string }) => Promise<string>
  switchNetwork: (network: 'livenet' | 'testnet') => Promise<null>
  switchChain: (chain: { readonly enum: 'BITCOIN_MAINNET' | 'BITCOIN_TESTNET' }) => Promise<null>
  on: (event: string, handler: ProviderListener) => BitcoinProvider
  removeListener: (event: string, handler: ProviderListener) => BitcoinProvider
  disconnect: () => Promise<void>
}

function createBitcoinProvider(host: ProviderHost): BitcoinProvider {
  const request = (method: string, params: readonly unknown[] = []) =>
    host.request('bitcoin', { method, params })
  const provider: BitcoinProvider = {
    request: args => host.request('bitcoin', args),
    connect: () =>
      request('connect') as Promise<{ readonly address: string; readonly publicKey: string }>,
    requestAccounts: () => request('requestAccounts') as Promise<readonly string[]>,
    getAccounts: () => request('getAccounts') as Promise<readonly string[]>,
    getNetwork: () => request('getNetwork') as Promise<'livenet' | 'testnet'>,
    getChain: () => request('getChain') as Promise<Readonly<Record<string, unknown>>>,
    getPublicKey: () => request('getPublicKey') as Promise<string>,
    getBalance: () =>
      request('getBalance') as Promise<{
        readonly confirmed: number
        readonly unconfirmed: number
        readonly total: number
      }>,
    sendBitcoin: (recipient, satoshis, options) =>
      request('sendBitcoin', [
        recipient,
        satoshis,
        ...(options === undefined ? [] : [options])
      ]) as Promise<string>,
    signMessage: (message, type) =>
      request('signMessage', [message, ...(type === undefined ? [] : [type])]) as Promise<string>,
    signPsbt: (psbtHex, options) =>
      request('signPsbt', [
        psbtHex,
        ...(options === undefined ? [] : [options])
      ]) as Promise<string>,
    signPsbts: (psbtHexes, options) =>
      request('signPsbts', [psbtHexes, ...(options === undefined ? [] : [options])]) as Promise<
        readonly string[]
      >,
    pushPsbt: psbtHex => request('pushPsbt', [psbtHex]) as Promise<string>,
    pushTx: options => request('pushTx', [options]) as Promise<string>,
    switchNetwork: network => request('switchNetwork', [network]) as Promise<null>,
    switchChain: chain => request('switchChain', [chain]) as Promise<null>,
    on(event, handler) {
      host.on('bitcoin', event, handler)
      return provider
    },
    removeListener(event, handler) {
      host.off('bitcoin', event, handler)
      return provider
    },
    async disconnect() {
      await request('disconnect')
    }
  }
  return Object.freeze(provider)
}

export const bitcoinInjectedProvider: InjectedChainProvider = {
  chainId: 'bitcoin',
  featureFlag: 'chain.bitcoin',
  displayName: 'Bitcoin',
  create: createBitcoinProvider
}
