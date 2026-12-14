import type { ChainHostPorts, ChainSolanaTransferController } from '@/core/chains/module'
import { createSolanaWalletRuntimeError } from '@/core/chains/solana'
import { mapSolanaWalletRuntimeError } from './solana-wallet-runtime-error'

interface TransferRequest {
  readonly transactionId: string
}

function runtimeFailure(error: unknown): Error {
  if (error instanceof Error) return error
  if (typeof error === 'string' && error.length > 0) return new Error(error)
  return new Error(JSON.stringify(error))
}

export function createSolanaTransferHandlers(
  getController: () => ChainSolanaTransferController | null,
  ports: ChainHostPorts
) {
  function handle(
    run: (controller: ChainSolanaTransferController, message: unknown) => Promise<unknown>,
    { monitor = false } = {}
  ) {
    return (message: unknown, _sender?: unknown, sendResponse?: (response?: unknown) => void) => {
      const reply = sendResponse ?? (() => undefined)
      const controller = getController()
      if (!controller) {
        reply(runtimeFailure(createSolanaWalletRuntimeError('unavailable')))
        return true
      }
      void run(controller, message)
        .then(result => {
          if (monitor) {
            void ports.scheduleSolanaMonitorAlarm({ when: Date.now() + 100 })
          }
          reply(result)
        })
        .catch(error => reply(runtimeFailure(mapSolanaWalletRuntimeError(error))))
      return true
    }
  }

  return {
    'network/transfer|prepare|solana': handle((controller, message) => {
      const request = message as {
        readonly intent: unknown
        readonly nearIntentsBinding?: unknown
      }
      return controller.prepare(request.intent, request.nearIntentsBinding)
    }),
    'network/transfer|pending|solana': handle((controller, message) =>
      controller.getPendingApproval((message as TransferRequest).transactionId)
    ),
    'network/transfer|approve|solana': handle(
      (controller, message) => {
        const request = message as TransferRequest & { readonly payloadFingerprint: string }
        return controller.approve(request.transactionId, request.payloadFingerprint)
      },
      { monitor: true }
    ),
    'network/transfer|reject|solana': handle((controller, message) =>
      controller.reject((message as TransferRequest).transactionId)
    ),
    'network/transfer|resume|solana': handle(
      (controller, message) =>
        controller.resumeBroadcast((message as TransferRequest).transactionId),
      { monitor: true }
    )
  }
}
