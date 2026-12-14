import { bitcoinChain } from './chains/bitcoin'
import { evmChain, getKnownEvmNetworkIdentities } from './chains/evm'
import { nearChain } from './chains/near'
import { solanaChain } from './chains/solana'
import { zcashChain } from './chains/zcash'

const CHAIN_ICON_BASE_URL = 'https://assets.zknoir.com/chain'

interface ChainIconConfig {
  readonly file: string
}

const CHAIN_ICONS: Readonly<Record<string, ChainIconConfig>> = Object.freeze({
  ...zcashChain.icons,
  ...bitcoinChain.icons,
  ...evmChain.icons,
  ...solanaChain.icons,
  ...nearChain.icons,
  aptos: { file: 'aptos.svg' },
  network: { file: 'network.svg' },
  sui: { file: 'sui.svg' },
  tron: { file: 'tron.svg' },
  trx: { file: 'tron.svg' }
})

export function formatConfiguredChainIconUrl(chain: string): string | undefined {
  const value = chain.trim().toLowerCase()
  const oldLocalIcon = /^\/icons\/chains\/([a-z0-9-]+)\.(?:svg|png|webp)$/.exec(value)
  const normalized = oldLocalIcon?.[1] ?? value
  if (isDynamicEvmChainIcon(normalized)) return undefined
  const config = CHAIN_ICONS[normalized]
  return config ? `${CHAIN_ICON_BASE_URL}/${config.file}` : undefined
}

export function isDynamicEvmChainIcon(chain: string): boolean {
  return /^eip155:[1-9][0-9]*$/.test(chain) && Number.isSafeInteger(Number(chain.slice(7)))
}

export function resolveEvmChainIconAlias(chainId: string): string {
  for (const mode of ['mainnet', 'testnet'] as const) {
    const known = getKnownEvmNetworkIdentities(mode).find(network => network.chainId === chainId)
    if (known) return known.iconChain
  }
  return isDynamicEvmChainIcon(chainId) ? chainId : 'custom-evm'
}

export function evmApprovalIconChain(chainId: string, iconChain?: string): string {
  if (iconChain && iconChain !== 'evm') return iconChain
  return resolveEvmChainIconAlias(chainId)
}
