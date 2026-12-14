import { NATIVE_TRANSFER_DAPP_RUNTIME_METHODS } from './native-transfer'

export const NEAR_DAPP_RUNTIME_METHODS = Object.freeze([
  ...NATIVE_TRANSFER_DAPP_RUNTIME_METHODS,
  'getNetwork',
  'signTransaction',
  'requestSignTransactions',
  'signAndSendTransaction',
  'signAndSendTransactions',
  'signMessage'
] as const)

export type NearDAppRuntimeMethod = (typeof NEAR_DAPP_RUNTIME_METHODS)[number]

export const nearDappMethods = {
  chainId: 'near',
  methods: NEAR_DAPP_RUNTIME_METHODS
} as const
