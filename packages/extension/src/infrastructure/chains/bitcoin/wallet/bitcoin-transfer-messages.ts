import { createBitcoinWalletRuntimeError } from '@/core/chains/bitcoin'
import type { ChainBitcoinTransferController, ChainHostPorts } from '@/core/chains/module'
import {
  isOwnExtensionRouteSender,
  type RuntimeMessageSenderLike
} from '@/lib/runtime-message-security'
import { mapBitcoinWalletRuntimeError } from './bitcoin-wallet-runtime-error'

interface PrepareTransferRequest {
  readonly intent: unknown
  readonly nearIntentsBinding?: unknown
  readonly feeTier?: unknown
  readonly bitcoinAddressType?: unknown
  readonly rheaSwapBinding?: unknown
}

interface TransferRequest {
  readonly transactionId: string
}

interface TransferApprovalRequest extends TransferRequest {
  readonly payloadFingerprint: string
}

function runtimeFailure(error: unknown): Error {
  if (error instanceof Error) return error
  if (typeof error === 'string' && error.length > 0) return new Error(error)
  return new Error(JSON.stringify(error))
}

export function createBitcoinTransferHandlers(
  getController: () => ChainBitcoinTransferController | null,
  ports: ChainHostPorts
) {
  function handle(
    run: (controller: ChainBitcoinTransferController, message: unknown) => Promise<unknown>,
    { hardwareOnly = false, monitor = false } = {}
  ) {
    return (message: unknown, sender?: unknown, sendResponse?: (response?: unknown) => void) => {
      const reply = sendResponse ?? (() => undefined)
      const controller = getController()
      if (!controller) {
        reply(runtimeFailure(createBitcoinWalletRuntimeError('unavailable')))
        return true
      }
      if (
        hardwareOnly &&
        !isOwnExtensionRouteSender(
          sender as RuntimeMessageSenderLike,
          chrome.runtime.id,
          '/hardware/bitcoin-sign'
        ) &&
        !isOwnExtensionRouteSender(
          sender as RuntimeMessageSenderLike,
          chrome.runtime.id,
          '/hardware/ledger-sign'
        )
      ) {
        reply(runtimeFailure(createBitcoinWalletRuntimeError('invalid-request')))
        return true
      }
      void run(controller, message)
        .then(result => {
          if (monitor) {
            void ports.scheduleBitcoinMonitorAlarm({ when: Date.now() + 100 })
          }
          reply(result)
        })
        .catch(error => reply(runtimeFailure(mapBitcoinWalletRuntimeError(error))))
      return true
    }
  }

  return {
    'network/transfer|prepare|bitcoin': handle((controller, message) => {
      const request = message as PrepareTransferRequest
      return controller.prepare(
        request.intent,
        request.nearIntentsBinding,
        request.feeTier,
        request.bitcoinAddressType,
        undefined,
        request.rheaSwapBinding
      )
    }),
    'network/transfer|pending|bitcoin': handle((controller, message) =>
      controller.getPendingApproval((message as TransferRequest).transactionId)
    ),
    'network/transfer|approve|bitcoin': handle(
      (controller, message) => {
        const request = message as TransferApprovalRequest
        return controller.approve(request.transactionId, request.payloadFingerprint)
      },
      { monitor: true }
    ),
    'network/transfer|keystone-sign|bitcoin': handle(
      (controller, message) =>
        controller.getExternalSigningRequest((message as TransferRequest).transactionId),
      { hardwareOnly: true }
    ),
    'network/transfer|keystone-submit|bitcoin': handle(
      (controller, message) => {
        const request = message as TransferApprovalRequest & { readonly signedPsbtBase64: string }
        return controller.submitExternalSignature(
          request.transactionId,
          request.payloadFingerprint,
          request.signedPsbtBase64
        )
      },
      { hardwareOnly: true, monitor: true }
    ),
    'network/transfer|reject|bitcoin': handle((controller, message) =>
      controller.reject((message as TransferRequest).transactionId)
    ),
    'network/transfer|resume|bitcoin': handle(
      (controller, message) =>
        controller.resumeBroadcast((message as TransferRequest).transactionId),
      { monitor: true }
    )
  }
}
