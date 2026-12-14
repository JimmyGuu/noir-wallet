import { createBitcoinEsploraClient } from './bitcoin-esplora-client'

export async function attestBitcoinEsploraEndpoint(
  chainId: string,
  baseUrl: string,
  signal?: AbortSignal
): Promise<void> {
  await createBitcoinEsploraClient({ chainId, baseUrl }).assertExpectedChain(signal)
}
