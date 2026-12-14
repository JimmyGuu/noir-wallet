import type { ChainDappHandler, ChainHostPorts } from '@/core/chains/module'
import type { BitcoinDAppRuntimeMethod } from '@/core/dapp/methods/bitcoin'

export function createBitcoinDappModuleHandler(ports: ChainHostPorts): ChainDappHandler {
  return {
    async request(request, origin, tab) {
      const handler = ports.readBitcoinDappHandler()
      if (!handler) throw new Error('Bitcoin dApp runtime is unavailable')
      const params = Array.isArray(request.params) ? request.params : undefined
      return handler.request(
        {
          method: request.method as BitcoinDAppRuntimeMethod,
          ...(params === undefined ? {} : { params })
        },
        origin,
        tab as {
          readonly title?: string
          readonly favIconUrl?: string
          readonly pageUrl?: string
        }
      )
    }
  }
}
