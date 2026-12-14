import { DEFAULT_REQUEST_TIMEOUT_MS } from '@/config/extension'
import { RheaSwapHttpError } from '@/services/clients/crosschain/error'
import { fetchCrossChainToTokens, fetchFromTokens } from '@/services/clients/crosschain/api'
import { isDeprecatedIntentsToken } from '@/services/clients/near-intents/assets'
import {
  normalizeCrossChainToTokenList,
  normalizeFromTokenList
} from '@/services/swap/catalog/rhea'
import {
  RHEA_SWAP_CHAIN_CATALOG,
  toRheaSwapToken,
  type RheaSwapCatalogResult,
  type RheaSwapToken
} from './model'

const MAXIMUM_CONCURRENT_CHAIN_READS = 4

function mergeCatalogTokens(tokens: readonly RheaSwapToken[]): readonly RheaSwapToken[] {
  const unique = new Map<string, RheaSwapToken>()
  for (const token of tokens) {
    if (isDeprecatedIntentsToken(token)) continue
    const key = token.isNative
      ? `${token.rheaChainId}:native:${token.assetId}`
      : `${token.rheaChainId}:${token.rheaAddress}`
    const previous = unique.get(key)
    unique.set(
      key,
      previous
        ? Object.freeze({
            ...previous,
            sources: Object.freeze([...new Set([...previous.sources, ...token.sources])])
          })
        : token
    )
  }
  return Object.freeze([...unique.values()])
}

function parseTokenListChainIds(value: readonly number[]): readonly number[] {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.length > RHEA_SWAP_CHAIN_CATALOG.length
  ) {
    throw new Error('Invalid RHEA Swap chain list')
  }
  const supported = new Set(RHEA_SWAP_CHAIN_CATALOG.map(chain => chain.tokenListChainId))
  if (
    value.some(chainId => !Number.isSafeInteger(chainId) || !supported.has(chainId)) ||
    new Set(value).size !== value.length
  ) {
    throw new Error('Invalid RHEA Swap chain list')
  }
  return Object.freeze([...value])
}

async function readChainTokens(
  direction: 'from' | 'cross-chain-to',
  chainId: number,
  accessToken: string,
  signal?: AbortSignal
): Promise<RheaSwapCatalogResult> {
  const transport = { apiKey: accessToken, timeoutMs: DEFAULT_REQUEST_TIMEOUT_MS, signal }
  const raw =
    direction === 'from'
      ? await fetchFromTokens(chainId, transport)
      : await fetchCrossChainToTokens(chainId, transport)
  const rows =
    direction === 'from'
      ? normalizeFromTokenList(raw, chainId)
      : normalizeCrossChainToTokenList(raw, chainId)
  const rawCount =
    direction === 'from'
      ? Object.keys(raw as Record<string, unknown>).length
      : (raw as { tokens: unknown[] }).tokens.length
  if (rows.length !== rawCount) {
    throw new RheaSwapHttpError(
      'INVALID_API_RESPONSE',
      'tokens',
      direction === 'from'
        ? 'RHEA source catalog is incomplete'
        : 'RHEA destination catalog is incomplete'
    )
  }
  const tokens: RheaSwapToken[] = []
  let malformed = false
  for (const item of rows) {
    try {
      tokens.push(toRheaSwapToken(item))
    } catch {
      malformed = true
    }
  }
  return Object.freeze({
    tokens: Object.freeze(tokens),
    failedChainIds: Object.freeze(malformed ? [chainId] : [])
  })
}

/** Public RHEA token lists. Does not open a quote session. */
export async function readRheaSwapTokenCatalog(input: {
  readonly direction: 'from' | 'cross-chain-to'
  readonly tokenListChainIds: readonly number[]
  readonly signal?: AbortSignal
}): Promise<RheaSwapCatalogResult> {
  const accessToken = __RHEA_SWAP_ACCESS_TOKEN__.trim()
  if (!accessToken) throw new Error('RHEA Swap is unavailable')
  const chainIds = parseTokenListChainIds(input.tokenListChainIds)
  const tokens: RheaSwapToken[] = []
  const failedChainIds: number[] = []
  let cursor = 0
  const worker = async () => {
    while (cursor < chainIds.length) {
      const chainId = chainIds[cursor++]
      try {
        const result = await readChainTokens(input.direction, chainId, accessToken, input.signal)
        for (const token of result.tokens) tokens.push(token)
        if (result.failedChainIds.length > 0) failedChainIds.push(chainId)
      } catch {
        failedChainIds.push(chainId)
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(MAXIMUM_CONCURRENT_CHAIN_READS, chainIds.length) }, worker)
  )
  return Object.freeze({
    tokens: mergeCatalogTokens(tokens),
    failedChainIds: Object.freeze(failedChainIds.sort((left, right) => left - right))
  })
}
