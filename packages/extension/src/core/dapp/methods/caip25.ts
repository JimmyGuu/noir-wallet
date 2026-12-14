export const CAIP25_RUNTIME_METHODS = Object.freeze([
  'wallet_createSession',
  'wallet_getSession',
  'wallet_getTokenList',
  'wallet_openTokenManager',
  'wallet_revokeSession',
  'wallet_invokeMethod'
] as const)

export type Caip25RuntimeMethod = (typeof CAIP25_RUNTIME_METHODS)[number]

export const caip25DappMethods = {
  chainId: 'multichain',
  methods: CAIP25_RUNTIME_METHODS
} as const
