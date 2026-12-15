import {
  decodeBase58,
  decodeBase64,
  encodeBase64,
  normalizeSolanaTransactionOptions,
  registerSolanaWalletStandard,
  type SolanaTransactionOptions
} from '../solana-wallet-standard'
import type { InjectedChainProvider } from './descriptor'
import type { ProviderHost, ProviderListener } from './host'
import { readNativeAccounts, readNativeConnectResult } from './native-account'

export interface SolanaPublicKey {
  readonly toBytes: () => Uint8Array
  readonly toBuffer: () => Uint8Array
  readonly toString: () => string
  readonly equals: (value: { readonly toString: () => string }) => boolean
}

export interface SolanaProvider {
  readonly isNoirWallet: true
  readonly isConnected: boolean
  readonly publicKey: SolanaPublicKey | null
  connect: () => Promise<{ readonly publicKey: SolanaPublicKey }>
  getAccounts: () => Promise<readonly string[]>
  disconnect: () => Promise<void>
  signTransaction: (
    transaction: Uint8Array,
    options?: Pick<SolanaTransactionOptions, 'preflightCommitment' | 'minContextSlot'>
  ) => Promise<Uint8Array>
  signAllTransactions: (transactions: readonly Uint8Array[]) => Promise<readonly Uint8Array[]>
  signAndSendTransaction: (
    transaction: Uint8Array,
    options?: SolanaTransactionOptions
  ) => Promise<{ readonly signature: string }>
  signMessage: (
    message: Uint8Array
  ) => Promise<{ readonly signature: Uint8Array; readonly publicKey: Uint8Array }>
  on: (event: string, handler: ProviderListener) => SolanaProvider
  removeListener: (event: string, handler: ProviderListener) => SolanaProvider
}

function createSolanaPublicKey(address: string): SolanaPublicKey {
  const bytes = decodeBase58(address, 32)
  return Object.freeze({
    toBytes: () => new Uint8Array(bytes),
    toBuffer: () => new Uint8Array(bytes),
    toString: () => address,
    equals: (value: { readonly toString: () => string }) => value?.toString() === address
  })
}

function createSolanaProvider(host: ProviderHost): SolanaProvider {
  const request = (method: string, params: readonly unknown[] = []) =>
    host.request('solana', { method, params })
  let publicKey: SolanaPublicKey | null = null
  const updateAccount = (value: unknown) => {
    const address = Array.isArray(value) && typeof value[0] === 'string' ? value[0] : null
    const previousAddress = publicKey?.toString() ?? null
    publicKey = address ? createSolanaPublicKey(address) : null
    if (address !== previousAddress) host.emit('solana', 'accountChanged', publicKey)
  }
  const provider: SolanaProvider = {
    isNoirWallet: true,
    get isConnected() {
      return publicKey !== null
    },
    get publicKey() {
      return publicKey
    },
    async connect() {
      const connection = readNativeConnectResult(await request('connect'), 'Solana')
      updateAccount([connection.address])
      if (!publicKey) throw new Error('No Solana account was authorized.')
      host.emit('solana', 'connect', publicKey)
      return Object.freeze({ publicKey })
    },
    async getAccounts() {
      return readNativeAccounts(await request('getAccounts'), 'Solana')
    },
    async disconnect() {
      await request('disconnect')
      updateAccount([])
      host.emit('solana', 'disconnect', undefined)
    },
    async signTransaction(transaction, options) {
      if (!(transaction instanceof Uint8Array))
        throw new TypeError('Transaction bytes are required.')
      const normalized = normalizeSolanaTransactionOptions(options, false)
      return decodeBase64(
        (await request('signTransaction', [
          encodeBase64(transaction),
          ...(normalized === undefined ? [] : [normalized])
        ])) as string
      )
    },
    async signAllTransactions(transactions) {
      if (
        !Array.isArray(transactions) ||
        !transactions.every(value => value instanceof Uint8Array)
      ) {
        throw new TypeError('Transaction byte arrays are required.')
      }
      const result = (await request('signAllTransactions', [
        transactions.map(encodeBase64)
      ])) as readonly string[]
      return Object.freeze(result.map(decodeBase64))
    },
    async signAndSendTransaction(transaction, options) {
      if (!(transaction instanceof Uint8Array))
        throw new TypeError('Transaction bytes are required.')
      const normalized = normalizeSolanaTransactionOptions(options, true)
      const signature = (await request('signAndSendTransaction', [
        encodeBase64(transaction),
        ...(normalized === undefined ? [] : [normalized])
      ])) as string
      return Object.freeze({ signature })
    },
    async signMessage(message) {
      if (!(message instanceof Uint8Array)) throw new TypeError('Message bytes are required.')
      const result = (await request('signMessage', [encodeBase64(message)])) as {
        readonly signature: string
        readonly publicKey: string
      }
      return Object.freeze({
        signature: decodeBase58(result.signature, 64),
        publicKey: decodeBase58(result.publicKey, 32)
      })
    },
    on(event, handler) {
      host.on('solana', event, handler)
      return provider
    },
    removeListener(event, handler) {
      host.off('solana', event, handler)
      return provider
    }
  }
  host.on('solana', 'accountsChanged', updateAccount)
  queueMicrotask(() =>
    provider
      .getAccounts()
      .then(updateAccount)
      .catch(() => {})
  )
  return Object.freeze(provider)
}

function registerSolanaProvider(_provider: unknown, host: ProviderHost): void {
  registerSolanaWalletStandard({
    chain: host.networkMode === 'testnet' ? 'solana:devnet' : 'solana:mainnet',
    request: (method, params = []) => host.request('solana', { method, params }),
    onAccountCapabilitiesChanged: listener => {
      host.on('solana', 'accountCapabilitiesChanged', value => {
        if (!Array.isArray(value)) return
        listener(
          value.flatMap(item =>
            item &&
            typeof item === 'object' &&
            typeof item.address === 'string' &&
            typeof item.signMessage === 'boolean'
              ? [{ address: item.address, signMessage: item.signMessage }]
              : []
          )
        )
      })
    },
    onAccountsChanged: listener => {
      host.on('solana', 'accountsChanged', value => {
        listener(Array.isArray(value) ? value.filter(item => typeof item === 'string') : [])
      })
    }
  })
}

export const solanaInjectedProvider: InjectedChainProvider = {
  chainId: 'solana',
  featureFlag: 'chain.solana',
  displayName: 'Solana',
  create: createSolanaProvider,
  registerWalletStandard: registerSolanaProvider
}
