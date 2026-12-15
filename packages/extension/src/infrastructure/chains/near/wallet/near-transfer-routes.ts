export const nearTransferRouteSpecs = [
  {
    type: 'network/transfer',
    auth: 'session',
    action: 'prepare',
    chain: 'near',
    handler: 'network/transfer|prepare|near',
    parsed: true,
    keepPayloadAction: false
  },
  {
    type: 'network/transfer',
    auth: 'session',
    action: 'pending',
    chain: 'near',
    handler: 'network/transfer|pending|near',
    parsed: true,
    keepPayloadAction: false
  },
  {
    type: 'network/transfer',
    auth: 'session',
    action: 'approve',
    chain: 'near',
    handler: 'network/transfer|approve|near',
    parsed: true,
    keepPayloadAction: false
  },
  {
    type: 'network/transfer',
    auth: 'session',
    action: 'reject',
    chain: 'near',
    handler: 'network/transfer|reject|near',
    parsed: true,
    keepPayloadAction: false
  },
  {
    type: 'network/transfer',
    auth: 'session',
    action: 'resume',
    chain: 'near',
    handler: 'network/transfer|resume|near',
    parsed: true,
    keepPayloadAction: false
  }
] as const
