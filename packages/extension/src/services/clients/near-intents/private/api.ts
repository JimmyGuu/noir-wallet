import { fetchWithTimeout, jsonRequestInit } from '@/lib/fetch-utils'
import { logDevelopmentError, logger } from '@/lib/logger'
import type { ConfidentialFundingContext } from './types'

const REQUEST_TIMEOUT_MS = 30_000

export class ConfidentialFundingApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly ambiguous: boolean,
    readonly businessCode: number | null = null,
    options?: ErrorOptions
  ) {
    super(message, options)
    this.name = 'ConfidentialFundingApiError'
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function optionalString(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key]
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

export function requiredString(
  record: Record<string, unknown>,
  key: string,
  label: string
): string {
  const value = record[key]
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label} is missing`)
  return value.trim()
}

export function positiveRaw(value: unknown, label: string): string {
  if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value)) {
    throw new Error(`${label} is invalid`)
  }
  return value
}

export function optionalRaw(value: unknown): string | undefined {
  return typeof value === 'string' && /^\d+$/.test(value) ? value : undefined
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text()
  let body: unknown = null
  try {
    body = text ? JSON.parse(text) : null
  } catch (error) {
    logDevelopmentError('[Confidential Funding] Invalid JSON response', error)
    throw new ConfidentialFundingApiError(
      response.ok
        ? 'Confidential service returned invalid data'
        : `Confidential request failed (${response.status})`,
      response.status,
      false,
      null,
      { cause: error }
    )
  }
  if (!response.ok) {
    const message = isRecord(body)
      ? (optionalString(body, 'message') ??
        optionalString(body, 'msg') ??
        optionalString(body, 'error'))
      : undefined
    throw new ConfidentialFundingApiError(
      message ?? `Confidential request failed (${response.status})`,
      response.status,
      false
    )
  }
  if (isRecord(body) && typeof body.code === 'number') {
    if (body.code !== 0) {
      throw new ConfidentialFundingApiError(
        optionalString(body, 'msg') ??
          optionalString(body, 'message') ??
          'Confidential request failed',
        response.status,
        false,
        body.code
      )
    }
    return body.data
  }
  return body
}

export async function requestJson(
  url: string,
  { json, ...init }: RequestInit & { json?: unknown } = {},
  accessToken?: string
): Promise<unknown> {
  try {
    const response = await fetchWithTimeout(url, {
      ...jsonRequestInit(
        init,
        json,
        accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined
      ),
      timeoutMs: REQUEST_TIMEOUT_MS,
      acceptHttpErrors: true
    })
    return await readJson(response)
  } catch (error) {
    if (!init.signal?.aborted)
      logger.error('[Confidential Funding] HTTP request failed', undefined, undefined, error)
    if (error instanceof ConfidentialFundingApiError) throw error
    throw new ConfidentialFundingApiError(
      'Confidential service is temporarily unavailable',
      null,
      true
    )
  }
}

export function oneClickUrl(context: ConfidentialFundingContext, path: string): string {
  return `${context.config.oneClickApiUrl}${path}`
}

export function swapUrl(context: ConfidentialFundingContext, path: string): string {
  return `${context.config.rheaSwapApiUrl}${path}`
}

export function requireSwapToken(context: ConfidentialFundingContext): string {
  return requireRheaToken(context, 'swap')
}

export function requireRheaToken(
  context: ConfidentialFundingContext,
  purpose: 'send' | 'swap'
): string {
  const token = (purpose === 'send' ? context.sendAccessToken : context.rheaAccessToken).trim()
  if (!token) throw new Error(`RHEA ${purpose === 'send' ? 'Send' : 'Swap'} is unavailable`)
  return token
}
