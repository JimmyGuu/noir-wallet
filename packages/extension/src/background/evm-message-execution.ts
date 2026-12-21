import { loadActiveEvmPortfolioContext } from '@/infrastructure/chains/evm'
import { resolveEvmDeviceIdentity } from '@/infrastructure/keyring/evm-device-adapter'
import { createEvmMessageSigningClass } from '@/infrastructure/keyring/evm-message-signing'
import { HardwareEvmSigningContextResolver } from '@/infrastructure/keyring/hardware-evm-signing-context'
import type { EvmMultichainSigningClient } from '@/infrastructure/keyring/multichain/evm-signing-client'
import {
  IndexedDbCredentialRepository,
  IndexedDbStorageV2Repository
} from '@/infrastructure/persistence/repositories'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import { credentialSession } from './credential-session'
import {
  hardwareEvmMessageSummary,
  requestHardwareEvmMessageSignature
} from './hardware-evm-signing'

export type {
  EvmMessageRequest,
  EvmMessageReview
} from '@/infrastructure/keyring/evm-message-signing'

export const EvmMessageExecution = createEvmMessageSigningClass(hardwareEvmMessageSummary)
export type EvmMessageExecution = InstanceType<typeof EvmMessageExecution>

export function createEvmMessageExecution(signer: EvmMultichainSigningClient): EvmMessageExecution {
  const storage = new IndexedDbStorageV2Repository()
  const resolver = new HardwareEvmSigningContextResolver({
    storageRepository: storage,
    credentialRepository: new IndexedDbCredentialRepository(),
    credentials: credentialSession,
    network: DEFAULT_NETWORK
  })
  return new EvmMessageExecution({
    signer,
    loadContext: chainId => loadActiveEvmPortfolioContext(storage, chainId),
    hardware: {
      getUnlockEpoch: () => credentialSession.getUnlockEpoch(),
      resolve: (context, mode) =>
        resolveEvmDeviceIdentity(context, mode, resolver.resolve.bind(resolver)),
      sign: (request, binding) => requestHardwareEvmMessageSignature(resolver, request, binding)
    }
  })
}
