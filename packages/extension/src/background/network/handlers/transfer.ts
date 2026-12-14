import type { RuntimeRouteSpec } from '@/background/runtime/bind'
import { bitcoinTransferRouteSpecs } from '@/infrastructure/chains/bitcoin'
import { evmTransferRouteSpecs } from '@/infrastructure/chains/evm'
import { nearTransferRouteSpecs } from '@/infrastructure/chains/near'
import { solanaTransferRouteSpecs } from '@/infrastructure/chains/solana'

export const transferRoutes: readonly RuntimeRouteSpec[] = [
  ...evmTransferRouteSpecs,
  ...bitcoinTransferRouteSpecs,
  ...solanaTransferRouteSpecs,
  ...nearTransferRouteSpecs
]
