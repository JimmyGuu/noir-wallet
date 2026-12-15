import { CHAIN_MODULES } from '@/infrastructure/chains'
import type {
  ChainDappHandler,
  ChainDappRequest,
  ChainHostPorts,
  ChainMonitor,
  ChainWalletHandler,
  ChainWalletHandlers,
  ChainWalletRouteSpec
} from '@/core/chains/module'

export interface ChainModuleHostModule {
  readonly family: string
  readonly featureFlag: string
  readonly wallet?: {
    readonly routes: readonly ChainWalletRouteSpec[]
    create(ports: ChainHostPorts): ChainWalletHandlers
  }
  readonly dapp?: {
    readonly namespace: string
    readonly approvalActions: readonly string[]
    providerError(code: number, message: string): Error
    create(ports: ChainHostPorts): ChainDappHandler
  }
  readonly monitor?: {
    readonly alarm: string
    create(ports: ChainHostPorts): ChainMonitor
  }
}

export interface ChainModuleWalletRoute {
  readonly type: 'network/transfer'
  readonly auth: 'session'
  readonly action: string
  readonly chain: string
  readonly handler: string
  readonly parsed: boolean
  readonly keepPayloadAction: boolean
  readonly restoreActionFrom?: string
}

export interface ChainModuleMonitorBinding {
  readonly family: string
  readonly alarm: string
  readonly monitor: ChainMonitor
}

export interface ChainModuleHost {
  readonly walletRoutes: readonly ChainModuleWalletRoute[]
  hasDapp(namespace: string): boolean
  dispatchWallet(handlerKey: string, message: unknown): Promise<ChainModuleDispatch>
  dispatchDapp(
    namespace: string,
    request: ChainDappRequest,
    origin: string,
    tab?: unknown
  ): Promise<ChainModuleDispatch>
  monitorFor(family: string): ChainModuleMonitorBinding | undefined
  walletHandler(handlerKey: string): ChainWalletHandler | undefined
}

export type ChainModuleDispatch =
  | { readonly handled: false }
  | { readonly handled: true; readonly result: unknown }

function unavailableChainHostPorts(): ChainHostPorts {
  const unavailable = (): never => {
    throw new Error('Chain host ports are unavailable')
  }
  return {
    readSolanaTransferController: unavailable,
    readSolanaDappHandler: unavailable,
    readNearTransferController: unavailable,
    readNearDappHandler: unavailable,
    readChainEndpointSettings: unavailable,
    trackEvent: unavailable,
    hasUnlockSession: unavailable,
    runActiveOperation: unavailable,
    requestExternalApproval: unavailable,
    createSolanaSigner: unavailable,
    createSolanaNativeDapp: unavailable,
    createNearSigner: unavailable,
    createNearNativeDapp: unavailable,
    scheduleSolanaMonitorAlarm: unavailable,
    clearSolanaMonitorAlarm: unavailable,
    readBitcoinTransferController: unavailable,
    readBitcoinDappHandler: unavailable,
    scheduleBitcoinMonitorAlarm: unavailable,
    clearBitcoinMonitorAlarm: unavailable,
    notifyBitcoinBalanceChanged: unavailable,
    scheduleNearMonitorAlarm: unavailable,
    clearNearMonitorAlarm: unavailable,
    reportSendBroadcast: unavailable,
    readEvmTransferRouter: unavailable,
    readEvmTransferCatalog: unavailable,
    createEvmSigner: unavailable,
    createEvmHardwareSigner: unavailable,
    scheduleEvmMonitorAlarm: unavailable,
    clearEvmMonitorAlarm: unavailable,
    hasEvmMonitorAlarm: unavailable,
    scheduleNearIntentsMonitorAlarm: unavailable,
    recordRheaSwapBroadcast: unavailable,
    notifyActivityUpdated: unavailable,
    readEvmMonitorNetworks: unavailable,
    readEvmDappRuntime: unavailable,
    readEvmDappSessionStorage: unavailable
  }
}

export function createChainModuleHost(input: {
  readonly modules?: Readonly<Record<string, ChainModuleHostModule>>
  readonly enabledFlags: readonly string[]
  readonly ports?: ChainHostPorts
}): ChainModuleHost {
  const enabled = new Set(input.enabledFlags)
  const ports = input.ports ?? unavailableChainHostPorts()
  const source: Readonly<Record<string, ChainModuleHostModule>> = input.modules ?? CHAIN_MODULES
  const modules = Object.values(source).filter(module => enabled.has(module.featureFlag))
  const walletHandlers = new Map<string, ChainWalletHandler>()
  const walletModules = new Set<string>()
  const dappHandlers = new Map<string, ChainDappHandler>()
  const dappModules = new Map<string, ChainModuleHostModule>()
  const monitors = new Map<string, ChainModuleMonitorBinding>()

  const walletRoutes = modules.flatMap(module => {
    if (!module.wallet) return []
    const actions = new Set<string>()
    return module.wallet.routes.map(route => {
      if (actions.has(route.action)) {
        throw new Error(`Duplicate wallet route action ${route.action} for ${module.family}`)
      }
      actions.add(route.action)
      return Object.freeze({
        type: 'network/transfer' as const,
        auth: 'session' as const,
        action: route.action,
        chain: module.family,
        handler: `network/transfer|${route.action}|${module.family}`,
        parsed: route.parsed ?? true,
        keepPayloadAction: route.keepPayloadAction ?? false,
        ...(route.restoreActionFrom === undefined
          ? {}
          : { restoreActionFrom: route.restoreActionFrom })
      })
    })
  })

  for (const module of modules) {
    if (!module.dapp) continue
    if (!dappModules.has(module.dapp.namespace)) dappModules.set(module.dapp.namespace, module)
  }

  function walletHandler(handlerKey: string): ChainWalletHandler | undefined {
    const cached = walletHandlers.get(handlerKey)
    if (cached) return cached
    const route = walletRoutes.find(item => item.handler === handlerKey)
    if (!route) return undefined
    const module = modules.find(item => item.family === route.chain && item.wallet)
    if (!module?.wallet || walletModules.has(module.family)) return walletHandlers.get(handlerKey)
    const created = module.wallet.create(ports)
    walletModules.add(module.family)
    for (const item of module.wallet.routes) {
      const handler = created[item.action]
      if (!handler) continue
      walletHandlers.set(`network/transfer|${item.action}|${module.family}`, handler)
    }
    return walletHandlers.get(handlerKey)
  }

  function dappHandler(namespace: string): ChainDappHandler | undefined {
    const cached = dappHandlers.get(namespace)
    if (cached) return cached
    const module = dappModules.get(namespace)
    if (!module?.dapp) return undefined
    const created = module.dapp.create(ports)
    dappHandlers.set(namespace, created)
    return created
  }

  return Object.freeze({
    walletRoutes: Object.freeze(walletRoutes),
    hasDapp(namespace: string) {
      return dappModules.has(namespace)
    },
    async dispatchWallet(handlerKey: string, message: unknown) {
      const handler = walletHandler(handlerKey)
      if (!handler) return { handled: false as const }
      return { handled: true as const, result: await handler(message) }
    },
    async dispatchDapp(
      namespace: string,
      request: ChainDappRequest,
      origin: string,
      tab?: unknown
    ) {
      const handler = dappHandler(namespace)
      if (!handler) return { handled: false as const }
      return { handled: true as const, result: await handler.request(request, origin, tab) }
    },
    monitorFor(family: string) {
      const cached = monitors.get(family)
      if (cached) return cached
      const module = modules.find(item => item.family === family && item.monitor)
      if (!module?.monitor) return undefined
      const binding = Object.freeze({
        family: module.family,
        alarm: module.monitor.alarm,
        monitor: module.monitor.create(ports)
      })
      monitors.set(family, binding)
      return binding
    },
    walletHandler
  })
}
