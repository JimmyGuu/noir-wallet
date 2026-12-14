export const solanaTransferRouteSpecs = [
  {
    type: 'network/transfer',
    auth: 'session',
    action: 'prepare',
    chain: 'solana',
    handler: 'network/transfer|prepare|solana',
    parsed: true,
    keepPayloadAction: false
  },
  {
    type: 'network/transfer',
    auth: 'session',
    action: 'pending',
    chain: 'solana',
    handler: 'network/transfer|pending|solana',
    parsed: true,
    keepPayloadAction: false
  },
  {
    type: 'network/transfer',
    auth: 'session',
    action: 'approve',
    chain: 'solana',
    handler: 'network/transfer|approve|solana',
    parsed: true,
    keepPayloadAction: false
  },
  {
    type: 'network/transfer',
    auth: 'session',
    action: 'reject',
    chain: 'solana',
    handler: 'network/transfer|reject|solana',
    parsed: true,
    keepPayloadAction: false
  },
  {
    type: 'network/transfer',
    auth: 'session',
    action: 'resume',
    chain: 'solana',
    handler: 'network/transfer|resume|solana',
    parsed: true,
    keepPayloadAction: false
  }
] as const
