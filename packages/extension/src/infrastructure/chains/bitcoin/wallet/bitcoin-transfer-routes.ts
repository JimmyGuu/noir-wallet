export const bitcoinTransferRouteSpecs = [
  {
    type: 'network/transfer',
    auth: 'session',
    action: 'prepare',
    chain: 'bitcoin',
    handler: 'network/transfer|prepare|bitcoin',
    parsed: true,
    keepPayloadAction: false
  },
  {
    type: 'network/transfer',
    auth: 'session',
    action: 'pending',
    chain: 'bitcoin',
    handler: 'network/transfer|pending|bitcoin',
    parsed: true,
    keepPayloadAction: false
  },
  {
    type: 'network/transfer',
    auth: 'session',
    action: 'approve',
    chain: 'bitcoin',
    handler: 'network/transfer|approve|bitcoin',
    parsed: true,
    keepPayloadAction: false
  },
  {
    type: 'network/transfer',
    auth: 'session',
    action: 'keystone-sign',
    chain: 'bitcoin',
    handler: 'network/transfer|keystone-sign|bitcoin',
    parsed: true,
    keepPayloadAction: false
  },
  {
    type: 'network/transfer',
    auth: 'session',
    action: 'keystone-submit',
    chain: 'bitcoin',
    handler: 'network/transfer|keystone-submit|bitcoin',
    parsed: true,
    keepPayloadAction: false
  },
  {
    type: 'network/transfer',
    auth: 'session',
    action: 'reject',
    chain: 'bitcoin',
    handler: 'network/transfer|reject|bitcoin',
    parsed: true,
    keepPayloadAction: false
  },
  {
    type: 'network/transfer',
    auth: 'session',
    action: 'resume',
    chain: 'bitcoin',
    handler: 'network/transfer|resume|bitcoin',
    parsed: true,
    keepPayloadAction: false
  }
] as const
