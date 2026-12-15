import { NOIR_WALLET_PROVIDER_ICON, NOIR_WALLET_PROVIDER_NAME } from '../provider-brand'

export interface ProviderRequestArguments {
  readonly method: string
  readonly params?: readonly unknown[] | Readonly<Record<string, unknown>>
}

export type ProviderListener = (data: unknown) => void

export interface ProviderHost {
  readonly appVersion: string
  readonly networkMode: 'mainnet' | 'testnet'
  readonly rdns: string
  readonly providerName: string
  readonly providerIcon: string
  request(chainId: string, args: ProviderRequestArguments): Promise<unknown>
  on(chainId: string, event: string, handler: ProviderListener): void
  off(chainId: string, event: string, handler: ProviderListener): void
  emit(chainId: string, eventName: string, data: unknown): void
}

interface ProviderErrorValue {
  readonly code: number
  readonly message: string
}

class ProviderRpcError extends Error {
  readonly code: number

  constructor(error: ProviderErrorValue) {
    super(error.message)
    this.name = 'ProviderRpcError'
    this.code = error.code
  }
}

const REQUEST_TIMEOUT_MS = 300_000
const eventListeners = new Map<string, Set<ProviderListener>>()

function generateRequestId(): string {
  return `noir_${crypto.randomUUID()}`
}

function parseProviderError(value: unknown): ProviderErrorValue {
  if (typeof value === 'string' && value.length > 0) {
    return Object.freeze({ code: -32603, message: value })
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>
    if (
      Number.isSafeInteger(record.code) &&
      typeof record.message === 'string' &&
      record.message.length > 0
    ) {
      return Object.freeze({ code: record.code as number, message: record.message })
    }
  }
  return Object.freeze({ code: -32603, message: 'Noir Wallet returned an invalid error.' })
}

function emitProviderEvent(chainId: string, eventName: string, data: unknown): void {
  const handlers = eventListeners.get(`${chainId}:${eventName}`)
  if (!handlers) return
  for (const handler of [...handlers]) {
    try {
      handler(data)
    } catch (error) {
      console.error(`[Noir Wallet Provider - ${chainId}] event handler failed:`, error)
    }
  }
}

function addProviderListener(chainId: string, event: string, handler: ProviderListener): void {
  if (typeof event !== 'string' || event.length === 0 || typeof handler !== 'function') {
    throw new TypeError('Provider event and handler are required.')
  }
  const key = `${chainId}:${event}`
  const handlers = eventListeners.get(key) ?? new Set<ProviderListener>()
  handlers.add(handler)
  eventListeners.set(key, handlers)
}

function removeProviderListener(chainId: string, event: string, handler: ProviderListener): void {
  const key = `${chainId}:${event}`
  const handlers = eventListeners.get(key)
  handlers?.delete(handler)
  if (handlers?.size === 0) eventListeners.delete(key)
}

function requestProvider(
  bridgeReady: Promise<void>,
  chainId: string,
  args: ProviderRequestArguments
) {
  if (
    !args ||
    typeof args !== 'object' ||
    typeof args.method !== 'string' ||
    args.method.length === 0 ||
    args.method.length > 128 ||
    (args.params !== undefined &&
      !Array.isArray(args.params) &&
      (typeof args.params !== 'object' || args.params === null))
  ) {
    throw new ProviderRpcError({ code: -32602, message: 'Invalid provider request.' })
  }

  return new Promise<unknown>((resolve, reject) => {
    const requestId = generateRequestId()
    let settled = false
    const timeoutHandle = window.setTimeout(() => {
      settled = true
      window.removeEventListener('message', responseHandler)
      reject(new ProviderRpcError({ code: 4900, message: 'Noir Wallet request timed out.' }))
    }, REQUEST_TIMEOUT_MS)

    const responseHandler = (event: MessageEvent) => {
      if (event.source !== window) return
      if (event.data?.target !== 'noir-provider') return
      if (event.data?.requestId !== requestId) return

      settled = true
      window.clearTimeout(timeoutHandle)
      window.removeEventListener('message', responseHandler)
      if (event.data.error !== undefined) {
        reject(new ProviderRpcError(parseProviderError(event.data.error)))
      } else {
        resolve(event.data.result)
      }
    }

    window.addEventListener('message', responseHandler)
    void bridgeReady.then(() => {
      if (settled) return
      window.postMessage(
        {
          target: 'noir-content-script',
          type: 'NOIR_REQUEST',
          requestId,
          chainId,
          payload: {
            method: args.method,
            ...(args.params === undefined ? {} : { params: args.params })
          }
        },
        window.location.origin
      )
    })
  })
}

export function createProviderHost(): ProviderHost {
  const bridgeReady = new Promise<void>(resolve => {
    window.addEventListener('noirwallet#bridgeReady', () => resolve(), { once: true })
    window.dispatchEvent(new Event('noirwallet#requestBridgeReady'))
  })
  return {
    appVersion: import.meta.env.NOIR_APP_VERSION,
    networkMode: import.meta.env.NOIR_NETWORK_MODE,
    rdns: import.meta.env.NOIR_WALLET_RDNS,
    providerName: NOIR_WALLET_PROVIDER_NAME,
    providerIcon: NOIR_WALLET_PROVIDER_ICON,
    request: (chainId, args) => requestProvider(bridgeReady, chainId, args),
    on: (chainId, event, handler) => addProviderListener(chainId, event, handler),
    off: (chainId, event, handler) => removeProviderListener(chainId, event, handler),
    emit: (chainId, eventName, data) => emitProviderEvent(chainId, eventName, data)
  }
}
