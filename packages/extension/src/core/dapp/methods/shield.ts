export const SHIELD_DAPP_RUNTIME_METHODS = Object.freeze([
  'shield_getQuote',
  'shield_getSupportedChains',
  'shield_getSupportedTokens',
  'shield_getTransactionStatus',
  'shield_receive',
  'shield_transfer',
  'shield_refreshBalances'
] as const)

export type ShieldDAppRuntimeMethod = (typeof SHIELD_DAPP_RUNTIME_METHODS)[number]

export const shieldDappMethods = {
  chainId: 'shield',
  methods: SHIELD_DAPP_RUNTIME_METHODS
} as const
