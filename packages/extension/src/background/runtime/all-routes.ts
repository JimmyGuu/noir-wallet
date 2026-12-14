import { accountRuntimeRoutes } from '@/background/account/routes'
import { activityRuntimeRoutes } from '@/background/activity/routes'
import { bitcoinRuntimeRoutes } from '@/background/bitcoin/routes'
import { credentialsRuntimeRoutes } from '@/background/credentials/routes'
import { dappRuntimeRoutes } from '@/background/dapp/routes'
import { hardwareRuntimeRoutes } from '@/background/hardware/routes'
import { networkRuntimeRoutes } from '@/background/network/routes'
import { platformRuntimeRoutes } from '@/background/platform/routes'
import { receiveRuntimeRoutes } from '@/background/receive/routes'
import { shieldRuntimeRoutes } from '@/background/shield/routes'
import { swapRuntimeRoutes } from '@/background/swap/routes'
import { walletRuntimeRoutes } from '@/background/wallet/routes'
import type { MessageHandler } from '@/background/message-dispatch'
import { bindPresentRuntimeRoutes } from './bind'
import { retainHandlers } from './routes'

export const allRuntimeRoutes = [
  ...accountRuntimeRoutes,
  ...activityRuntimeRoutes,
  ...bitcoinRuntimeRoutes,
  ...credentialsRuntimeRoutes,
  ...dappRuntimeRoutes,
  ...hardwareRuntimeRoutes,
  ...networkRuntimeRoutes,
  ...platformRuntimeRoutes,
  ...receiveRuntimeRoutes,
  ...shieldRuntimeRoutes,
  ...swapRuntimeRoutes,
  ...walletRuntimeRoutes
] as const

export function publishRuntimeHandlers(
  handlers: Readonly<Record<string, MessageHandler>>
): Record<string, MessageHandler> {
  return retainHandlers(handlers, bindPresentRuntimeRoutes(handlers, allRuntimeRoutes))
}
