export const NATIVE_TRANSFER_DAPP_RUNTIME_METHODS = Object.freeze([
  'connect',
  'requestAccounts',
  'getAccounts',
  'disconnect'
] as const)

export type NativeTransferDAppRuntimeMethod = (typeof NATIVE_TRANSFER_DAPP_RUNTIME_METHODS)[number]
