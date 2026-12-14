export const BITCOIN_DAPP_RUNTIME_METHODS = Object.freeze([
  'connect',
  'requestAccounts',
  'getAccounts',
  'getNetwork',
  'getChain',
  'getPublicKey',
  'getBalance',
  'sendBitcoin',
  'signMessage',
  'signPsbt',
  'signPsbts',
  'pushPsbt',
  'pushTx',
  'switchNetwork',
  'switchChain',
  'disconnect'
] as const)

export type BitcoinDAppRuntimeMethod = (typeof BITCOIN_DAPP_RUNTIME_METHODS)[number]

export const bitcoinDappMethods = {
  chainId: 'bitcoin',
  methods: BITCOIN_DAPP_RUNTIME_METHODS
} as const
