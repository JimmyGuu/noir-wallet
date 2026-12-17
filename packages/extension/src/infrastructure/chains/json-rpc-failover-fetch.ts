import { isNymTunnelError } from '@/core/nym/private-fetch-relay'
import { waitForSharedPromise } from '@/lib/async-utils'
import { FetchTimeoutError, fetchWithTimeout, jsonRequestInit } from '@/lib/fetch-utils'

const DEFAULT_RPC_COOLDOWN_MS = 60_000
const MAX_RPC_COOLDOWN_MS = 300_000

interface RpcEndpoint {
  readonly url: string
}

interface JsonRpcRequest {
  readonly jsonrpc: '2.0'
  readonly id: number
  readonly method: string
  readonly params: readonly unknown[] | Readonly<Record<string, unknown>>
}

interface JsonRpcRequestOptions {
  readonly timeoutMs: number
  readonly maxBytes: number
  readonly signal?: AbortSignal
}

type JsonRpcHttpResponse =
  | { readonly ok: false; readonly status: number; readonly retryAfterMs?: number }
  | { readonly ok: true; readonly validJson: false; readonly retryAfterMs?: number }
  | {
      readonly ok: true
      readonly validJson: true
      readonly body: unknown
      readonly retryAfterMs?: number
    }

/** URLs in `blockedUntil` stay skipped until that timestamp. Omit it to keep a sticky endpoint. */
export interface JsonRpcEndpointCooldown {
  readonly blockedUntil: Map<string, number>
  readonly now?: () => number
}

export type JsonRpcTransport = (
  url: string,
  request: JsonRpcRequest,
  options: JsonRpcRequestOptions,
  fetcher?: typeof fetch
) => Promise<JsonRpcHttpResponse>

export async function fetchJsonRpcResponse(
  url: string,
  request: JsonRpcRequest,
  options: JsonRpcRequestOptions,
  fetcher?: typeof fetch
): Promise<JsonRpcHttpResponse> {
  const response = await fetchWithTimeout(url, {
    ...jsonRequestInit(
      {
        method: 'POST',
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer'
      },
      request
    ),
    ...options,
    fetcher,
    acceptHttpErrors: 'status-only'
  })
  const retryAfter = retryAfterField(response.headers.get('retry-after'))
  if (!response.ok) return { ok: false, status: response.status, ...retryAfter }
  try {
    const body: unknown = await response.json()
    return { ok: true, validJson: true, body, ...retryAfter }
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    return { ok: true, validJson: false, ...retryAfter }
  }
}

function retryAfterField(value: string | null): { readonly retryAfterMs?: number } {
  const retryAfterMs = parseRetryAfterMs(value)
  return retryAfterMs === undefined ? {} : { retryAfterMs }
}

function parseRetryAfterMs(value: string | null): number | undefined {
  if (value === null) return undefined
  const normalized = value.trim()
  if (/^[0-9]+$/.test(normalized)) {
    const milliseconds = Number(normalized) * 1_000
    return Number.isSafeInteger(milliseconds) ? milliseconds : undefined
  }
  const retryAt = Date.parse(normalized)
  if (!Number.isFinite(retryAt)) return undefined
  const delay = retryAt - Date.now()
  return Number.isSafeInteger(delay) ? Math.max(0, delay) : undefined
}

function cooldownMs(retryAfterMs: number | undefined): number {
  if (retryAfterMs === undefined || !Number.isFinite(retryAfterMs) || retryAfterMs < 0) {
    return DEFAULT_RPC_COOLDOWN_MS
  }
  return Math.min(MAX_RPC_COOLDOWN_MS, retryAfterMs)
}

function rateLimitDelay(
  response: JsonRpcHttpResponse,
  requestId: number
): number | undefined | null {
  if (!response.ok) return response.status === 429 ? response.retryAfterMs : null
  if (!response.validJson) return null
  const decoded = response.body
  if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) return null
  const envelope = decoded as Record<string, unknown>
  if (envelope.id !== requestId) return null
  const error = envelope.error
  if (!error || typeof error !== 'object' || Array.isArray(error)) return null
  const code = (error as Record<string, unknown>).code
  if (code !== 429 && code !== -32_005) return null
  return response.retryAfterMs
}

function isTimeoutFailure(error: unknown): boolean {
  return (
    error instanceof FetchTimeoutError ||
    (error instanceof DOMException && error.name === 'TimeoutError')
  )
}

function isRetryableJsonRpcResponse(response: JsonRpcHttpResponse, requestId: number): boolean {
  if (!response.ok) {
    return (
      response.status === 401 ||
      response.status === 403 ||
      response.status === 429 ||
      response.status >= 500
    )
  }
  if (!response.validJson) return true
  const decoded = response.body
  if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) return true
  const envelope = decoded as Record<string, unknown>
  if (envelope.jsonrpc !== '2.0' || envelope.id !== requestId) return true
  const error = envelope.error
  if (error && typeof error === 'object' && !Array.isArray(error)) {
    const code = (error as Record<string, unknown>).code
    return code === 429 || code === -32_005
  }
  return !Object.prototype.hasOwnProperty.call(envelope, 'result')
}

export function createJsonRpcFailoverFetch(
  endpoints: readonly RpcEndpoint[],
  attest: (url: string, signal?: AbortSignal) => Promise<void>,
  fetchImplementation?: typeof fetch,
  cooldown?: JsonRpcEndpointCooldown
): JsonRpcTransport {
  if (endpoints.length === 0) throw new Error('No RPC endpoints configured')
  const verified = new Set<string>()
  const attesting = new Map<string, Promise<void>>()
  let activeIndex = 0
  const clock = () => cooldown?.now?.() ?? Date.now()
  const cooling = (url: string) => {
    const until = cooldown?.blockedUntil.get(url)
    return until !== undefined && until > clock()
  }
  const cool = (url: string, retryAfterMs: number | undefined) => {
    cooldown?.blockedUntil.set(url, clock() + cooldownMs(retryAfterMs))
  }
  const attestUrl = (url: string): Promise<void> => {
    const current = attesting.get(url)
    if (current) return current
    let started: Promise<void>
    try {
      // One caller's abort must not cancel the chain check shared with the others.
      started = Promise.resolve(attest(url))
    } catch (error) {
      started = Promise.reject(error)
    }
    const pending = started.finally(() => {
      if (attesting.get(url) === pending) attesting.delete(url)
    })
    attesting.set(url, pending)
    return pending
  }

  return async (_input, request, options, fetcher = fetchImplementation) => {
    const startedAt = Date.now()
    const overall = AbortSignal.timeout(options.timeoutMs)
    const signal = options.signal ? AbortSignal.any([options.signal, overall]) : overall
    // One hung endpoint must not spend the caller's whole deadline.
    const endpointBudgetMs = Math.max(1, Math.floor(options.timeoutMs / endpoints.length))
    const { method, id } = request
    const mayRetry =
      method !== 'sendTransaction' &&
      method !== 'broadcast_tx_async' &&
      method !== 'broadcast_tx_commit'
    let lastError: unknown
    const startIndex = cooldown ? 0 : activeIndex
    const remainingMs = () => Math.max(0, options.timeoutMs - (Date.now() - startedAt))
    const deadlineExhausted = () => overall.aborted || remainingMs() <= 0
    const throwIfStopped = () => {
      if (options.signal?.aborted) throw options.signal.reason
      if (deadlineExhausted()) throw new FetchTimeoutError(options.timeoutMs)
    }

    try {
      for (let offset = 0; offset < endpoints.length; offset += 1) {
        throwIfStopped()
        const index = (startIndex + offset) % endpoints.length
        const url = endpoints[index].url
        if (cooling(url)) continue
        const attemptMs = Math.min(remainingMs(), endpointBudgetMs)
        const attemptSignal = AbortSignal.any([signal, AbortSignal.timeout(attemptMs)])
        try {
          if (!verified.has(url)) {
            if (attemptSignal.aborted) throw attemptSignal.reason
            await waitForSharedPromise(attestUrl(url), attemptSignal)
            throwIfStopped()
            if (attemptSignal.aborted) {
              lastError = attemptSignal.reason
              continue
            }
            verified.add(url)
          }
        } catch (error) {
          throwIfStopped()
          if (!attemptSignal.aborted) verified.delete(url)
          lastError = error
          continue
        }
        try {
          const response = await fetchJsonRpcResponse(
            url,
            request,
            { ...options, timeoutMs: attemptMs, signal: attemptSignal },
            fetcher
          )
          throwIfStopped()
          if (attemptSignal.aborted) {
            verified.delete(url)
            lastError = attemptSignal.reason
            if (!mayRetry) throw lastError
            continue
          }
          const limited = rateLimitDelay(response, id)
          if (limited !== null) cool(url, limited)
          if (mayRetry && isRetryableJsonRpcResponse(response, id)) {
            lastError = new Error('RPC endpoint returned an invalid or unavailable response')
            verified.delete(url)
            continue
          }
          if (!cooldown) activeIndex = index
          return response
        } catch (error) {
          throwIfStopped()
          // The Nym tunnel failed, not this endpoint: the next one would wait on the same tunnel.
          if (isNymTunnelError(error)) throw error
          verified.delete(url)
          if (!mayRetry) throw error
          lastError = error
        }
      }
      throwIfStopped()
      if (isTimeoutFailure(lastError)) throw new FetchTimeoutError(options.timeoutMs)
      throw lastError ?? new Error('All RPC endpoints are unavailable')
    } catch (error) {
      if (isNymTunnelError(error)) throw error
      throwIfStopped()
      throw error
    }
  }
}
