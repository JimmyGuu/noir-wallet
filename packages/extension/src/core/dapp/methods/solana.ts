import { NATIVE_TRANSFER_DAPP_RUNTIME_METHODS } from './native-transfer'

export const SOLANA_DAPP_RUNTIME_METHODS = Object.freeze([
  ...NATIVE_TRANSFER_DAPP_RUNTIME_METHODS,
  'signTransaction',
  'signAllTransactions',
  'signAndSendTransaction',
  'signMessage'
] as const)

export type SolanaDAppRuntimeMethod = (typeof SOLANA_DAPP_RUNTIME_METHODS)[number]

export const solanaDappMethods = {
  chainId: 'solana',
  methods: SOLANA_DAPP_RUNTIME_METHODS
} as const
