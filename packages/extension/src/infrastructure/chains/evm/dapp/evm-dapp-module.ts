import type { ChainDappHandler, ChainHostPorts } from '@/core/chains/module'
import type { EvmDAppRequest, EvmDAppTabInfo } from './evm-dapp-handler'
import type { EvmDAppOriginRuntime } from './evm-dapp-origin-runtime'

export function createEvmDappModuleHandler(ports: ChainHostPorts): ChainDappHandler {
  return {
    async request(request, origin, tab) {
      const runtime = ports.readEvmDappRuntime() as EvmDAppOriginRuntime | null
      if (!runtime) throw new Error('EVM dApp runtime is unavailable')
      const payload: EvmDAppRequest = {
        method: request.method as EvmDAppRequest['method'],
        ...(request.params === undefined
          ? {}
          : { params: request.params as EvmDAppRequest['params'] })
      }
      return runtime.request(payload, origin, tab as EvmDAppTabInfo)
    }
  }
}
