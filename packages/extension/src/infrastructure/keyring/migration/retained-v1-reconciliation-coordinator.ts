import type { V1MetadataDiscovery } from '@/infrastructure/persistence/migrations'
import { buildAccountKey } from '@/core/wallet/account-scope'
import {
  matchesRemovalScope,
  parseDeletionRecords,
  parsePendingAccounts
} from '@/lib/wallet-metadata-storage'
import type { CredentialRepository, StorageV2Repository } from '@/ports/repositories'
import { isNativeV2CredentialKeyDomain } from '@/core/wallet/native-hardware-identity'
import { reconcileActiveHardwareCredentials } from './hardware-credential-reconciliation'
import { CredentialRemovalCoordinator } from './credential-removal-coordinator'
import {
  RetainedV1InventoryCoordinator,
  type RetainedV1InventoryResult
} from './retained-v1-inventory-coordinator'
import type {
  CompatibilityInventoryPort,
  RetainedV1InventoryInput
} from './retained-v1-inventory-support'

export interface RetainedV1ReconciliationCoordinatorOptions {
  readonly credentialRepository: CredentialRepository
  readonly storageRepository: StorageV2Repository
  readonly compatibilityWorker?: CompatibilityInventoryPort
  readonly now?: () => number
}

export interface RetainedV1ReconciliationResult {
  readonly status: 'synchronized' | 'already-synchronized'
  readonly generationId: string
  readonly removedKeyDomainIds: readonly string[]
  readonly removedAccountIds: readonly string[]
  readonly inventory: RetainedV1InventoryResult
}

function assertReconciliationDiscovery(
  discovery: V1MetadataDiscovery
): ReadonlyMap<string, ReadonlySet<string>> {
  if (discovery.status !== 'ready' || discovery.wallets.length === 0) {
    throw new Error(`V1 reconciliation metadata is not ready: ${discovery.status}`)
  }
  if (discovery.wallets.some(wallet => wallet.accounts.length === 0)) {
    throw new Error('V1 reconciliation cannot include a Wallet without Accounts')
  }
  if (!discovery.wallets.some(wallet => wallet.keySource === 'software')) {
    throw new Error('V1 reconciliation requires a software Wallet Set')
  }
  return new Map(
    discovery.wallets.map(wallet => [
      wallet.id,
      new Set(wallet.accounts.map(account => account.id))
    ])
  )
}

export class RetainedV1ReconciliationCoordinator {
  private readonly credentialRepository: CredentialRepository
  private readonly storageRepository: StorageV2Repository
  private readonly removal: CredentialRemovalCoordinator
  private readonly inventory: RetainedV1InventoryCoordinator
  private inFlight: Promise<RetainedV1ReconciliationResult> | null = null

  constructor(options: RetainedV1ReconciliationCoordinatorOptions) {
    this.credentialRepository = options.credentialRepository
    this.storageRepository = options.storageRepository
    this.removal = new CredentialRemovalCoordinator(options)
    this.inventory = new RetainedV1InventoryCoordinator(options)
  }

  synchronize(input: RetainedV1InventoryInput): Promise<RetainedV1ReconciliationResult> {
    if (this.inFlight) return this.inFlight
    this.inFlight = this.run(input).finally(() => {
      this.inFlight = null
    })
    return this.inFlight
  }

  private async run(input: RetainedV1InventoryInput): Promise<RetainedV1ReconciliationResult> {
    const desiredAccountsByWallet = assertReconciliationDiscovery(input.discovery)
    let pointer = await this.storageRepository.getActivePointer()
    if (!pointer) throw new Error('Storage V2 is not active')
    let source = await this.storageRepository.getSnapshot(pointer.generationId)
    if (!source) throw new Error('Active Storage V2 generation is missing')
    const { wallet_deleted_ids: deletedWallets, wallet_deleted_account_keys: deletedAccounts } =
      input.credentialEnvelopes
    const verifyGeneration = async (id: string, expected: string) => {
      const domain = source?.keyDomains.find(item => item.id === id)
      const credential =
        domain && (await this.credentialRepository.getCredentialSet(domain.credentialRef))
      if (
        !credential ||
        credential.manifest.keyDomainId !== id ||
        credential.manifest.credentialGenerationId !== expected
      ) {
        throw new Error('Pending removal does not match the active credential')
      }
    }
    const requireWalletDeletion = (id: string) => {
      if (
        desiredAccountsByWallet.has(id) ||
        input.discovery.reconnectWalletIds?.includes(id) ||
        !Array.isArray(deletedWallets) ||
        !deletedWallets.includes(id)
      ) {
        throw new Error('Retained V1 Wallet removal requires matching deletion evidence')
      }
    }
    const requireAccountDeletion = (walletId: string, accountId: string) => {
      if (
        desiredAccountsByWallet.get(walletId)?.has(accountId) ||
        !Array.isArray(deletedAccounts) ||
        (!deletedAccounts.includes(buildAccountKey('mainnet', walletId, accountId)) &&
          !deletedAccounts.includes(buildAccountKey('testnet', walletId, accountId)))
      ) {
        throw new Error('Retained V1 Account removal requires matching deletion evidence')
      }
    }
    if (source.keyDomains.some(keyDomain => keyDomain.source.kind === 'hardware')) {
      await reconcileActiveHardwareCredentials(
        this.credentialRepository,
        source,
        input.discovery,
        input.credentialEnvelopes,
        input.password,
        { allowRemovedWallets: true }
      )
    }
    const nativeIds = new Set<string>(
      source.keyDomains.filter(isNativeV2CredentialKeyDomain).map(domain => domain.id)
    )
    for (const domain of source.keyDomains) {
      if (nativeIds.has(domain.id) || desiredAccountsByWallet.has(domain.id)) continue
      requireWalletDeletion(domain.id)
      const record = parseDeletionRecords(input.credentialEnvelopes.wallet_deleted_records)[
        domain.id
      ]
      if (record) {
        const accounts = source.accounts.filter(item => item.keyDomainId === domain.id)
        if (!matchesRemovalScope(accounts, Array.isArray(record) ? record : record.accountIds)) {
          throw new Error('Pending removal does not match the active accounts')
        }
        if (!Array.isArray(record)) await verifyGeneration(domain.id, record.credentialGenerationId)
      } else if (
        input.credentialEnvelopes[`seed_${domain.id}`] ||
        input.credentialEnvelopes[`hw_${domain.id}`]
      ) {
        throw new Error('Retained V1 Wallet removal conflicts with an existing credential')
      }
    }
    for (const account of source.accounts) {
      const retained = desiredAccountsByWallet.get(account.keyDomainId)
      if (retained && !retained.has(account.id) && !nativeIds.has(account.keyDomainId)) {
        requireAccountDeletion(account.keyDomainId, account.id)
        const pending = parsePendingAccounts(
          input.credentialEnvelopes.wallet_pending_account_cleanup
        )
        for (const network of ['mainnet', 'testnet'] as const) {
          const key = buildAccountKey(network, account.keyDomainId, account.id)
          const record = pending[key]
          if (record === undefined) continue
          if (
            !Array.isArray(deletedAccounts) ||
            !deletedAccounts.includes(key) ||
            (typeof record === 'number' ? record : record.derivationIndex) !== account.accountIndex
          ) {
            throw new Error('Pending removal does not match the active account')
          }
          if (typeof record !== 'number')
            await verifyGeneration(account.keyDomainId, record.credentialGenerationId)
        }
      }
    }
    const removedKeyDomainIds: string[] = []
    const removedAccountIds: string[] = []
    const pendingRemoval = await this.credentialRepository.findIncompleteJournal('remove')
    if (pendingRemoval) {
      const transition = pendingRemoval.transitions[0]
      if (pendingRemoval.transitions.length !== 1) {
        throw new Error('Incomplete removal journal has invalid transitions')
      }
      if (transition.kind === 'replace') {
        await this.removal.resumePendingAccountReplacement(
          input.password,
          input.chains.zcashNetwork,
          requireAccountDeletion
        )
      } else if (transition.kind === 'retire') {
        requireWalletDeletion(transition.keyDomainId)
        await this.removal.removeWallet(transition.keyDomainId)
        removedKeyDomainIds.push(transition.keyDomainId)
      } else {
        throw new Error('Incomplete removal journal has invalid transitions')
      }
      pointer = (await this.storageRepository.getActivePointer()) ?? pointer
      source = (await this.storageRepository.getSnapshot(pointer.generationId)) ?? source
    }

    for (const keyDomain of source.keyDomains) {
      if (desiredAccountsByWallet.has(keyDomain.id) || isNativeV2CredentialKeyDomain(keyDomain)) {
        continue
      }
      requireWalletDeletion(keyDomain.id)
      await this.removal.removeWallet(keyDomain.id)
      removedKeyDomainIds.push(keyDomain.id)
    }

    pointer = (await this.storageRepository.getActivePointer()) ?? pointer
    source = (await this.storageRepository.getSnapshot(pointer.generationId)) ?? source
    for (const account of source.accounts) {
      const desiredAccounts = desiredAccountsByWallet.get(account.keyDomainId)
      if (!desiredAccounts || desiredAccounts.has(account.id) || nativeIds.has(account.keyDomainId))
        continue
      requireAccountDeletion(account.keyDomainId, account.id)
      await this.removal.removeAccount(
        account.keyDomainId,
        account.id,
        input.password,
        input.chains.zcashNetwork
      )
      removedAccountIds.push(account.id)
    }

    const inventory = await this.inventory.synchronize(input)
    const changed =
      removedKeyDomainIds.length > 0 ||
      removedAccountIds.length > 0 ||
      inventory.status === 'synchronized'
    return Object.freeze({
      status: changed ? 'synchronized' : 'already-synchronized',
      generationId: inventory.generationId,
      removedKeyDomainIds: Object.freeze(removedKeyDomainIds),
      removedAccountIds: Object.freeze(removedAccountIds),
      inventory
    })
  }
}
