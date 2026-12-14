import type { ChainHostPorts, ChainNearTransferController } from '@/core/chains/module'
import { createNearWalletRuntimeError } from '@/core/chains/near'
import { mapNearWalletRuntimeError } from './near-wallet-runtime-error'

function runtimeFailure(error: unknown): Error {
  if (error instanceof Error) return error
  if (typeof error === 'string' && error.length > 0) return new Error(error)
  return new Error(JSON.stringify(error))
}

interface TransferRequest {
  readonly transactionId: string
}

export function createNearTransferHandlers(
  getController: () => ChainNearTransferController | null,
  ports: ChainHostPorts
) {
  function handle(
    run: (controller: ChainNearTransferController, message: unknown) => Promise<unknown>,
    { monitor = false } = {}
  ) {
    return (message: unknown, _sender?: unknown, sendResponse?: (response?: unknown) => void) => {
      const reply = sendResponse ?? (() => undefined)
      const controller = getController()
      if (!controller) {
        reply(runtimeFailure(createNearWalletRuntimeError('unavailable')))
        return true
      }
      void run(controller, message)
        .then(result => {
          if (monitor) {
            void ports.scheduleNearMonitorAlarm({ when: Date.now() + 100 })
          }
          reply(result)
        })
        .catch(error => reply(runtimeFailure(mapNearWalletRuntimeError(error))))
      return true
    }
  }

  return {
    'network/transfer|prepare|near': handle((controller, message) => {
      const request = message as {
        readonly intent: unknown
        readonly nearIntentsBinding?: unknown
      }
      return controller.prepare(request.intent, request.nearIntentsBinding)
    }),
    'network/transfer|pending|near': handle((controller, message) =>
      controller.getPendingApproval((message as TransferRequest).transactionId)
    ),
    'network/transfer|approve|near': handle(
      (controller, message) => {
        const request = message as TransferRequest & { readonly payloadFingerprint: string }
        return controller.approve(request.transactionId, request.payloadFingerprint)
      },
      { monitor: true }
    ),
    'network/transfer|reject|near': handle((controller, message) =>
      controller.reject((message as TransferRequest).transactionId)
    ),
    'network/transfer|resume|near': handle(
      (controller, message) =>
        controller.resumeBroadcast((message as TransferRequest).transactionId),
      { monitor: true }
    )
  }
}
