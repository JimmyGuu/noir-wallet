import { bitcoinInjectedProvider } from './bitcoin'
import { evmInjectedProvider } from './evm'
import { nearInjectedProvider } from './near'
import { solanaInjectedProvider } from './solana'
import { zcashInjectedProvider } from './zcash'

export const INJECTED_CHAIN_PROVIDERS = Object.freeze([
  evmInjectedProvider,
  bitcoinInjectedProvider,
  solanaInjectedProvider,
  nearInjectedProvider,
  zcashInjectedProvider
])
