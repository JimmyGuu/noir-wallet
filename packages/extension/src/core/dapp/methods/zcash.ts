export const ZCASH_DAPP_RUNTIME_METHODS = Object.freeze([
  'zcash_getAccounts',
  'zcash_requestAccounts',
  'zcash_getBalance',
  'zcash_getMaxTransfer',
  'zcash_getPublicKey',
  'zcash_getAddresses',
  'zcash_sendTransaction',
  'zcash_signMessage',
  'zcash_exportViewingKey',
  'zcash_shieldFunds',
  'zcash_switchNetwork',
  'zcash_checkLendingMcaAccount',
  'zcash_disconnect'
] as const)

export type ZcashDAppRuntimeMethod = (typeof ZCASH_DAPP_RUNTIME_METHODS)[number]

export const zcashDappMethods = {
  chainId: 'zcash',
  methods: ZCASH_DAPP_RUNTIME_METHODS
} as const
