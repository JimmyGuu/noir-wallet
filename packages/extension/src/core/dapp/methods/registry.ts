import { bitcoinDappMethods } from './bitcoin'
import { caip25DappMethods } from './caip25'
import { evmDappMethods } from './evm'
import { nearDappMethods } from './near'
import { shieldDappMethods } from './shield'
import { solanaDappMethods } from './solana'
import { zcashDappMethods } from './zcash'

export const DAPP_METHOD_TABLES = Object.freeze([
  zcashDappMethods,
  evmDappMethods,
  bitcoinDappMethods,
  solanaDappMethods,
  nearDappMethods,
  caip25DappMethods,
  shieldDappMethods
] as const)

export type DAppProviderChainId = (typeof DAPP_METHOD_TABLES)[number]['chainId']
