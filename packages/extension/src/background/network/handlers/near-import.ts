import type { RuntimeRouteSpec } from '@/background/runtime/bind'

export const nearImportRoutes: readonly RuntimeRouteSpec[] = [
  {
    type: 'network/near-import',
    auth: 'session',
    action: 'discover',
    chain: 'near',
    handler: 'network/near-import|discover|near',
    parsed: true,
    keepPayloadAction: false
  },
  {
    type: 'network/near-import',
    auth: 'session',
    action: 'discover-phrase',
    chain: 'near',
    handler: 'network/near-import|discover-phrase|near',
    parsed: true,
    keepPayloadAction: false
  },
  {
    type: 'network/near-import',
    auth: 'session',
    action: 'commit',
    chain: 'near',
    handler: 'network/near-import|commit|near',
    parsed: true,
    keepPayloadAction: false
  }
]
