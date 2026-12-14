import { registerNearConnectWallet } from '../near-connect-wallet'
import type { InjectedChainProvider } from './descriptor'
import type { ProviderHost, ProviderListener } from './host'
import {
  NEAR_ML_DSA_65_SIGNATURE_BASE64_CHARACTERS,
  readNativeAccounts,
  readNativeConnectResult,
  readNearPublicKey
} from './native-account'

export interface NearProvider {
  requestSignIn: (params?: {
    readonly contractId?: string
    readonly methodNames?: readonly string[]
  }) => Promise<{ readonly accountId: string; readonly accessKey: { readonly publicKey: string } }>
  getAccounts: () => Promise<readonly string[]>
  getNetwork: () => Promise<'near:mainnet' | 'near:testnet'>
  signOut: () => Promise<void>
  isSignedIn: () => boolean
  getAccountId: () => string | null
  signTransaction: (params: unknown) => Promise<string>
  requestSignTransactions: (
    params: unknown
  ) => Promise<{ readonly txs: readonly { readonly signedTx: string }[] }>
  signAndSendTransaction: (params: unknown) => Promise<Readonly<Record<string, unknown>>>
  signAndSendTransactions: (
    params: unknown
  ) => Promise<readonly Readonly<Record<string, unknown>>[]>
  signMessage: (params: unknown) => Promise<{
    readonly accountId: string
    readonly publicKey: string
    readonly signature: string
    readonly state?: string
  }>
  on: (event: string, handler: ProviderListener) => NearProvider
  removeListener: (event: string, handler: ProviderListener) => NearProvider
}

function readNearSignedMessage(value: unknown): {
  readonly accountId: string
  readonly publicKey: string
  readonly signature: string
  readonly state?: string
} {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Noir Wallet returned an invalid NEAR message signature.')
  }
  const accountId = Reflect.get(value, 'accountId')
  const publicKey = Reflect.get(value, 'publicKey')
  const signature = Reflect.get(value, 'signature')
  const state = Reflect.get(value, 'state')
  const parsedPublicKey = readNearPublicKey(publicKey)
  const signatureLimit =
    parsedPublicKey?.startsWith('ml-dsa-65:') === true
      ? NEAR_ML_DSA_65_SIGNATURE_BASE64_CHARACTERS
      : 256
  if (
    typeof accountId !== 'string' ||
    accountId.length === 0 ||
    accountId.length > 128 ||
    !parsedPublicKey ||
    typeof signature !== 'string' ||
    signature.length === 0 ||
    signature.length > signatureLimit ||
    (state !== undefined && (typeof state !== 'string' || state.length > 2048))
  ) {
    throw new Error('Noir Wallet returned an invalid NEAR message signature.')
  }
  return Object.freeze({
    accountId,
    publicKey: parsedPublicKey,
    signature,
    ...(state === undefined ? {} : { state })
  })
}

function createNearProvider(host: ProviderHost): NearProvider {
  const request = (method: string, params: readonly unknown[] = []) =>
    host.request('near', { method, params })
  let accountId: string | null = null
  const updateAccount = (value: unknown) => {
    const next = Array.isArray(value) && typeof value[0] === 'string' ? value[0] : null
    const changed = next !== accountId
    accountId = next
    if (changed) host.emit('near', 'accountChanged', next ?? '')
  }
  const provider: NearProvider = {
    async requestSignIn() {
      const connection = readNativeConnectResult(await request('connect'), 'NEAR')
      updateAccount([connection.address])
      if (!accountId) throw new Error('No NEAR account was authorized.')
      host.emit('near', 'signIn', undefined)
      return Object.freeze({
        accountId,
        accessKey: Object.freeze({ publicKey: connection.publicKey })
      })
    },
    async getAccounts() {
      return readNativeAccounts(await request('getAccounts'), 'NEAR')
    },
    getNetwork: () => request('getNetwork') as Promise<'near:mainnet' | 'near:testnet'>,
    async signOut() {
      await request('disconnect')
      updateAccount([])
      host.emit('near', 'signOut', undefined)
    },
    isSignedIn: () => accountId !== null,
    getAccountId: () => accountId,
    signTransaction: params => request('signTransaction', [params]) as Promise<string>,
    requestSignTransactions: params =>
      request('requestSignTransactions', [params]) as Promise<{
        readonly txs: readonly { readonly signedTx: string }[]
      }>,
    signAndSendTransaction: params =>
      request('signAndSendTransaction', [params]) as Promise<Readonly<Record<string, unknown>>>,
    signAndSendTransactions: params =>
      request('signAndSendTransactions', [params]) as Promise<
        readonly Readonly<Record<string, unknown>>[]
      >,
    async signMessage(params) {
      if (!params || typeof params !== 'object') {
        throw new TypeError('NEAR message parameters are required.')
      }
      const nonce = Reflect.get(params, 'nonce')
      const normalized = {
        message: Reflect.get(params, 'message'),
        recipient: Reflect.get(params, 'recipient'),
        nonce: nonce instanceof Uint8Array ? [...nonce] : nonce,
        callbackUrl: Reflect.get(params, 'callbackUrl') ?? null,
        state: Reflect.get(params, 'state') ?? null
      }
      return readNearSignedMessage(await request('signMessage', [normalized]))
    },
    on(event, handler) {
      host.on('near', event, handler)
      return provider
    },
    removeListener(event, handler) {
      host.off('near', event, handler)
      return provider
    }
  }
  host.on('near', 'accountsChanged', updateAccount)
  queueMicrotask(() =>
    provider
      .getAccounts()
      .then(updateAccount)
      .catch(() => {})
  )
  return Object.freeze(provider)
}

function registerNearProvider(provider: unknown, host: ProviderHost): void {
  const nearProvider = provider as NearProvider
  registerNearConnectWallet({
    network: host.networkMode,
    version: host.appVersion,
    connect: async () => {
      const connection = await nearProvider.requestSignIn()
      return Object.freeze({
        accountId: connection.accountId,
        publicKey: connection.accessKey.publicKey
      })
    },
    disconnect: () => nearProvider.signOut(),
    getAccounts: () => nearProvider.getAccounts(),
    signAndSendTransaction: input => nearProvider.signAndSendTransaction(input),
    signAndSendTransactions: input => nearProvider.signAndSendTransactions(input),
    signMessage: input => nearProvider.signMessage(input)
  })
}

export const nearInjectedProvider: InjectedChainProvider = {
  chainId: 'near',
  featureFlag: 'chain.near',
  displayName: 'NEAR',
  create: createNearProvider,
  registerWalletStandard: registerNearProvider
}
