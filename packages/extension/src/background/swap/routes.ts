import { quoteRoutes } from './handlers/quote'
import { refreshAssetsRoutes } from './handlers/refresh-assets'
import { evmRoutes } from './handlers/evm'
import { signatureRoutes } from './handlers/signature'
import { solanaRoutes } from './handlers/solana'
import { nearRoutes } from './handlers/near'
import { submissionRoutes } from './handlers/submission'
import { combinedEvmRoutes } from './handlers/combined-evm'
import { continuationRoutes } from './handlers/continuation'
import { intentsRoutes } from './handlers/intents'
import { approvalRoutes } from './handlers/approval'

export const swapRuntimeRoutes = [
  ...quoteRoutes,
  ...refreshAssetsRoutes,
  ...evmRoutes,
  ...signatureRoutes,
  ...solanaRoutes,
  ...nearRoutes,
  ...submissionRoutes,
  ...combinedEvmRoutes,
  ...continuationRoutes,
  ...intentsRoutes,
  ...approvalRoutes
] as const
