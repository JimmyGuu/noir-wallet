import { parseChainId } from '@/core/chains/registry'
import {
  findLedgerPublicAccount,
  ledgerNearChainIdentity
} from '@/core/wallet/hardware-wallet-data'
import {
  IndexedDbCredentialRepository,
  IndexedDbStorageV2Repository
} from '@/infrastructure/persistence/repositories'
import { readActiveLedgerHardwareCredential } from '@/infrastructure/keyring/active-hardware-credential-inventory'
import type { NearReadRpc } from '@/infrastructure/chains/near'
import type {
  DeviceAccount,
  NativeDevice
} from '@/infrastructure/keyring/multichain/native-signing-commands'
import { hardwareOperations } from '@/core/keyring/domain/hardware-capabilities'
import { reportInlineSigningFailure } from '@/lib/inline-signing'
import type { NearDevice } from '@/infrastructure/keyring/multichain/near-signing-client'
import type { SolanaDevice } from '@/infrastructure/keyring/multichain/solana-signing-client'
import {
  NearMultichainSigningClient,
  readNearFullAccessKey
} from '@/infrastructure/keyring/multichain/near-signing-client'
import {
  SolanaMultichainSigningClient,
  type SolanaMultichainSigningClientOptions
} from '@/infrastructure/keyring/multichain/solana-signing-client'
import type { ChainId } from '@/core/chains/domain'
import type { StorageV2Snapshot } from '@/ports/repositories'
import { parseKeyDomainId, type KeyDomainId } from '@/core/keyring/domain'
import { credentialSession } from './credential-session'
import { requestLedgerSignature } from './ledger-signing-coordinator'

async function resolveLedgerSigningAccount(
  keyDomainId: KeyDomainId,
  chainId: ChainId,
  accountIndex: number,
  snapshot: StorageV2Snapshot
): Promise<DeviceAccount> {
  const family =
    parseChainId(chainId).namespace === 'solana'
      ? 'solana'
      : parseChainId(chainId).namespace === 'near'
        ? 'near'
        : null
  if (!family) throw new Error('Unsupported Ledger signing chain')
  const accounts = snapshot.accounts.filter(
    item =>
      item.keyDomainId === keyDomainId &&
      item.accountIndex === accountIndex &&
      item.id === snapshot.manifest.activeAccount?.accountId
  )
  if (accounts.length !== 1) throw new Error('Ledger account index does not match active account')
  const chainAccounts = snapshot.chainAccounts.filter(
    item =>
      item.scope.keyDomainId === keyDomainId &&
      item.scope.accountId === accounts[0].id &&
      item.scope.chainId === chainId
  )
  if (chainAccounts.length !== 1) throw new Error('Ledger chain account not registered')
  const credential = await readActiveLedgerHardwareCredential(
    new IndexedDbCredentialRepository(),
    snapshot,
    keyDomainId,
    await credentialSession.getProvisioningPassword()
  )
  const exported = findLedgerPublicAccount(credential, {
    family,
    accountIndex,
    derivationPath: chainAccounts[0].derivation.path
  })
  const chainIdentity =
    exported?.family === 'near' ? ledgerNearChainIdentity(exported) : exported?.address
  if (
    !exported ||
    chainAccounts[0].identity.kind !== 'account-identifier' ||
    chainAccounts[0].identity.value !== chainIdentity
  )
    throw new Error('Ledger public account does not match authenticated credential')
  return Object.freeze({
    accountId: accounts[0].id,
    path: exported.derivationPath,
    publicKey: exported.publicKey,
    address: exported.family === 'near' ? ledgerNearChainIdentity(exported) : exported.address
  })
}
export async function readLedgerProvisioningCredential(walletId: unknown) {
  if (typeof walletId !== 'string' || !(await credentialSession.hasUnlockSession()))
    throw new Error('Unlock the wallet before adding Ledger accounts')
  const storage = new IndexedDbStorageV2Repository()
  const pointer = await storage.getActivePointer()
  const snapshot = pointer ? await storage.getSnapshot(pointer.generationId) : null
  if (
    !snapshot ||
    snapshot.manifest.status !== 'verified' ||
    snapshot.manifest.sourceFingerprint !== pointer?.sourceFingerprint
  )
    throw new Error('Ledger Wallet storage unavailable')
  return readActiveLedgerHardwareCredential(
    new IndexedDbCredentialRepository(),
    snapshot,
    parseKeyDomainId(walletId),
    await credentialSession.getProvisioningPassword()
  )
}
type RegisteredDevice<Contract extends { requestSignature: unknown }> = {
  resolveAccount: (
    domain: KeyDomainId,
    chainId: ChainId,
    index: number,
    snapshot: StorageV2Snapshot
  ) => Promise<DeviceAccount>
  requestSignature: Contract['requestSignature']
}
const ledgerNear: RegisteredDevice<NearDevice> = {
  resolveAccount: resolveLedgerSigningAccount,
  requestSignature(request, binding, account) {
    const chainId = binding.scope.chainId
    if (chainId !== 'near:mainnet' && chainId !== 'near:testnet')
      throw new Error('Unexpected NEAR signing network')
    return requestLedgerSignature(
      { ...request, chainId, path: account.path, expectedPublicKey: account.publicKey },
      binding
    )
  }
}
const ledgerSolana: RegisteredDevice<SolanaDevice> = {
  resolveAccount: resolveLedgerSigningAccount,
  requestSignature: (request, binding, account) =>
    requestLedgerSignature(
      {
        ...request,
        chainId: binding.scope.chainId,
        path: account.path,
        expectedPublicKey: account.publicKey
      },
      binding
    )
}

function bindNativeDevice<Request, Response>(
  family: 'solana' | 'near',
  adapters: ReadonlyMap<string, RegisteredDevice<NativeDevice<Request, Response>>>
): NativeDevice<Request, Response> {
  return {
    async resolveAccount(domain, chainId, index) {
      if (!(await credentialSession.hasUnlockSession())) throw new Error('Wallet is locked')
      const storage = new IndexedDbStorageV2Repository()
      const pointer = await storage.getActivePointer()
      const snapshot = pointer ? await storage.getSnapshot(pointer.generationId) : null
      const source = snapshot?.keyDomains.find(item => item.id === domain)?.source
      if (
        !snapshot ||
        snapshot.manifest.status !== 'verified' ||
        snapshot.manifest.sourceFingerprint !== pointer?.sourceFingerprint ||
        snapshot.manifest.activeAccount?.keyDomainId !== domain ||
        !source ||
        parseChainId(chainId).namespace !== family
      )
        throw new Error('Active signing account changed')
      if (source.kind !== 'hardware') return null
      const adapter = adapters.get(source.vendor)
      if (!adapter || !hardwareOperations(source, family)?.transaction)
        throw new Error('Unsupported hardware signing account')
      const account = await adapter.resolveAccount(domain, chainId, index, snapshot)
      if (!account || account.accountId !== snapshot.manifest.activeAccount.accountId)
        throw new Error('Device account changed')
      return Object.freeze({ ...account, bindingId: source.vendor })
    },
    requestSignature(request, binding, account) {
      const adapter = account.bindingId && adapters.get(account.bindingId)
      if (!adapter) throw new Error('Device binding expired')
      return adapter.requestSignature(request, binding, account)
    },
    reportFailure: reportInlineSigningFailure
  }
}
export function createSolanaSigner(rpc?: SolanaMultichainSigningClientOptions['rpc']) {
  return new SolanaMultichainSigningClient({
    credentials: credentialSession,
    rpc,
    device: bindNativeDevice('solana', new Map([['ledger', ledgerSolana]]))
  })
}

export function createNearSigner(rpc: Pick<NearReadRpc, 'getAccessKey'>) {
  return new NearMultichainSigningClient({
    credentials: credentialSession,
    device: bindNativeDevice('near', new Map([['ledger', ledgerNear]])),
    readAccessKey: readNearFullAccessKey((accountId, publicKey, signal) =>
      rpc.getAccessKey(accountId, publicKey, signal)
    )
  })
}
