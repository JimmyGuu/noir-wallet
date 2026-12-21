import type { ChainDefinition, ChainFamily } from '@/core/chains/registry'
import { supportsEvmPrivateExecution } from '@/core/chains/evm/execution-capability'
import { supportsNearPrivateExecution } from '@/core/chains/near/execution-capability'
import type { HardwareCredentialMetadata, KeyDomainSource } from '@/core/keyring/domain'
import type { Network } from '@/types'

export interface ExecutionAccount {
  readonly accountIndex: number
  readonly walletSource:
    | KeyDomainSource
    | Readonly<{ kind: 'software' }>
    | Readonly<{ kind: 'hardware'; hardware?: HardwareCredentialMetadata }>
    | Readonly<{
        kind: 'private-key'
        chainFamily: Extract<KeyDomainSource, { kind: 'private-key' }>['chainFamily']
      }>
}

export type ExecutionMode = 'main' | 'private'
interface PrivateIdentityPolicy {
  readonly transfer: 'direct' | 'intent'
  kind(account: ExecutionAccount): 'derived' | 'bound' | 'unavailable'
  canSetup(account: ExecutionAccount, network: Network): boolean
  isAddress(value: unknown, addresses: readonly { value: string }[]): value is string
}

const policies: Partial<Record<ChainFamily, PrivateIdentityPolicy>> = {
  evm: {
    transfer: 'direct',
    kind: ({ walletSource }) =>
      supportsEvmPrivateExecution(walletSource) ? 'derived' : 'unavailable',
    canSetup: ({ walletSource }) => supportsEvmPrivateExecution(walletSource),
    isAddress: (value, addresses): value is string =>
      typeof value === 'string' &&
      /^0x[0-9a-fA-F]{40}$/.test(value) &&
      !addresses.some(item => item.value.toLowerCase() === value.toLowerCase())
  },
  near: {
    transfer: 'intent',
    kind: account => (supportsNearIdentity(account) ? 'derived' : 'unavailable'),
    canSetup: supportsNearIdentity,
    isAddress: (value, addresses): value is string =>
      typeof value === 'string' &&
      /^[0-9a-f]{64}$/.test(value) &&
      !addresses.some(item => item.value === value)
  }
}

function supportsNearIdentity({ walletSource, accountIndex }: ExecutionAccount) {
  return supportsNearPrivateExecution(
    walletSource.kind === 'private-key' ? { ...walletSource, accountIndex } : walletSource
  )
}

export function privateIdentityPolicy(chain: ChainDefinition) {
  const address = chain.capabilities.address
  return address.status === 'available' && address.privateIdentity === chain.family
    ? policies[chain.family]
    : undefined
}

export const unavailable = Object.freeze({
  transaction: false,
  personalSign: false,
  typedData: false,
  dapp: false,
  approval: false,
  combinedApproval: false
})

export function executionCapabilities(
  account: ExecutionAccount,
  chain: ChainDefinition,
  mode: ExecutionMode,
  network: Network,
  bound: boolean
) {
  const { signing, transaction } = chain.capabilities
  if (
    chain.network.kind !== network ||
    signing.status !== 'available' ||
    transaction.status !== 'available'
  )
    return unavailable
  const source = account.walletSource
  if (mode === 'private' && (!bound || !privateIdentityPolicy(chain)?.canSetup(account, network)))
    return unavailable
  if (
    source.kind === 'private-key' &&
    (source.chainFamily !== chain.namespace ||
      (chain.family === 'near' && account.accountIndex !== 0))
  )
    return unavailable
  const device =
    source.kind === 'hardware' ? ('vendor' in source ? source : source.hardware) : undefined
  if (source.kind === 'hardware' && !device?.capabilities.some(family => family === chain.family))
    return unavailable
  const personalSign = signing.messageFormats.includes('eip191')
  const typedData =
    signing.messageFormats.includes('eip712') && (!device || device.vendor === 'ledger')
  return Object.freeze({
    transaction: true,
    personalSign,
    typedData,
    dapp: typedData,
    approval: typedData,
    combinedApproval: typedData && !device
  })
}
