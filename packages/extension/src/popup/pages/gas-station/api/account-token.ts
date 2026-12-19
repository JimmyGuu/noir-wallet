import { request } from '@/lib/fetch'
import { NOIR_API_ORIGIN } from '@/services/noir-api-client'

type LoginProof = { address: string; time: number; signature: string }

/** The proof is created by the trusted keyring/Worker; this module never receives a private key. */
export class AccountTokenClient {
  constructor(private readonly origin: string = NOIR_API_ORIGIN) {
    const url = new URL(origin)
    if (
      url.protocol !== 'https:' ||
      url.pathname !== '/' ||
      url.search ||
      url.hash ||
      url.username ||
      url.password
    ) {
      throw new Error('Account authentication requires an HTTPS origin')
    }
  }

  async login(proof: LoginProof, signal?: AbortSignal): Promise<string> {
    if (
      !/^[0-9a-fA-F]{66}$/.test(proof.address) ||
      !Number.isSafeInteger(proof.time) ||
      !/^[A-Za-z0-9+/]{86}==$/.test(proof.signature)
    ) {
      throw new TypeError('Invalid account login proof')
    }
    const url = new URL('/v1/account/token', this.origin)
    url.searchParams.set('address', proof.address)
    url.searchParams.set('time', String(proof.time))
    url.searchParams.set('signature', proof.signature)
    const response = await request(url, {
      responseType: 'response',
      acceptHttpErrors: 'status-only',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal
    })
    if (!response.ok) throw new Error('Account authentication failed')
    const payload: unknown = await response.json()
    if (
      !isObject(payload) ||
      payload.code !== 0 ||
      !/^[0-9a-fA-F]{64}$/.test(String(payload.data))
    ) {
      throw new Error('Invalid account authentication response')
    }
    return payload.data as string
  }

  async logout(token: string, signal?: AbortSignal): Promise<void> {
    if (!/^[0-9a-fA-F]{64}$/.test(token)) throw new TypeError('Invalid account token')
    const response = await request(new URL('/v1/account/token', this.origin), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
      responseType: 'response',
      acceptHttpErrors: 'status-only',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal
    })
    if (!response.ok) throw new Error('Account logout failed')
    const payload: unknown = await response.json()
    if (!isObject(payload) || payload.code !== 0) throw new Error('Account logout failed')
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
