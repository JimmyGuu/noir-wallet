import { getEvmNetworkConfigs, type EvmNetworkConfig } from '@/config/networks'
import { listKeySourceAllowedAccountScopes } from '@/core/accounts/application'
import { parseAccountId } from '@/core/accounts/domain'
import type { ChainHostPorts, ChainMonitor } from '@/core/chains/module'
import { parseKeyDomainId } from '@/core/keyring/domain'
import { readActiveStorageV2Snapshot } from '@/core/keyring/application/active-storage-v2-snapshot'
import type { TransactionAccountScope } from '@/core/transactions/domain'
import { DedupPromise } from '@/lib/async-utils'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import {
  IndexedDbStorageV2Repository,
  IndexedDbTransactionRepository
} from '@/infrastructure/persistence/repositories'
import { createConfiguredEvmActivityHistorySource } from './index'
import { createConfiguredEvmRpcClient } from './evm-configured-rpc-client'
import { EvmTransactionMonitor, type EvmTransactionMonitorResult } from './evm-transaction-monitor'

async function loadEvmMonitorScopes(
  repository: Parameters<typeof readActiveStorageV2Snapshot>[0],
  chainId: string
) {
  const snapshot = await readActiveStorageV2Snapshot(repository)
  if (!snapshot) return Object.freeze([])
  return listKeySourceAllowedAccountScopes({
    chainId,
    family: 'evm',
    keyDomains: snapshot.keyDomains,
    chainAccounts: snapshot.chainAccounts
  })
}
const POLL_DELAY_MINUTES = 0.5
const MAXIMUM_FAILURE_DELAY_MINUTES = 8

function isRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

function parseScopes(value: unknown): readonly TransactionAccountScope[] {
  if (!Array.isArray(value) || value.length > 100) {
    throw new Error('Invalid EVM monitor Account scopes')
  }
  return Object.freeze(
    value.map(scope => {
      if (
        !isRecord(scope) ||
        Object.keys(scope).length !== 2 ||
        !Object.prototype.hasOwnProperty.call(scope, 'keyDomainId') ||
        !Object.prototype.hasOwnProperty.call(scope, 'accountId')
      ) {
        throw new Error('Invalid EVM monitor Account scope')
      }
      return Object.freeze({
        keyDomainId: parseKeyDomainId(scope.keyDomainId),
        accountId: parseAccountId(scope.accountId)
      })
    })
  )
}

export class BackgroundEvmTransactionMonitor implements ChainMonitor {
  private readonly storageRepository = new IndexedDbStorageV2Repository()
  private consecutiveFailurePolls = 0
  private nextPollAt = 0
  private readonly pollDedup = new DedupPromise<EvmTransactionMonitorResult>()
  private readonly monitors: readonly Readonly<{
    network: EvmNetworkConfig
    monitor: EvmTransactionMonitor
  }>[]

  constructor(
    networks: readonly EvmNetworkConfig[] = getEvmNetworkConfigs(DEFAULT_NETWORK),
    private readonly ports: ChainHostPorts
  ) {
    this.monitors = Object.freeze(
      networks.map(network => {
        const replacementSource = createConfiguredEvmActivityHistorySource(DEFAULT_NETWORK, network)
        return Object.freeze({
          network,
          monitor: new EvmTransactionMonitor({
            repository: new IndexedDbTransactionRepository(),
            chainId: network.chainId,
            rpc: createConfiguredEvmRpcClient(DEFAULT_NETWORK, network),
            ...(network.chainId === 'eip155:1' ? { concurrency: 2 } : {}),
            ...(replacementSource === undefined ? {} : { replacementSource })
          })
        })
      })
    )
  }

  async init(): Promise<EvmTransactionMonitorResult> {
    return this.pollDedup.run(() => this.pollPersisted())
  }

  async handleAlarm(): Promise<EvmTransactionMonitorResult> {
    return this.pollDedup.run(async () => {
      const remainingMs = this.nextPollAt - Date.now()
      if (remainingMs > 1_000) {
        await this.ports.scheduleEvmMonitorAlarm({
          delayInMinutes: remainingMs / 60_000
        })
        return Object.freeze({ checked: 0, applied: 0, unchanged: 0, errors: 0 })
      }
      return this.pollPersisted()
    })
  }

  async pollConformanceScopes(value: unknown): Promise<EvmTransactionMonitorResult> {
    if (!__MULTICHAIN_CONFORMANCE_RPC_ENABLED__) {
      throw new Error('EVM monitor conformance route is unavailable')
    }
    const scopes = parseScopes(value)
    return this.poll(this.monitors.map(entry => Object.freeze({ ...entry, scopes })))
  }

  async pollApprovalScope(chainId: string, scope: TransactionAccountScope): Promise<void> {
    const entry = this.monitors.find(candidate => candidate.network.chainId === chainId)
    if (!entry) return
    const result = await entry.monitor.poll([scope])
    if (result.applied > 0) {
      this.ports.notifyActivityUpdated()
    }
  }

  private async pollPersisted(): Promise<EvmTransactionMonitorResult> {
    return this.poll(
      await Promise.all(
        this.monitors.map(async entry =>
          Object.freeze({
            ...entry,
            scopes: await loadEvmMonitorScopes(this.storageRepository, entry.network.chainId)
          })
        )
      )
    )
  }

  private async poll(
    entries: readonly Readonly<{
      monitor: EvmTransactionMonitor
      scopes: readonly TransactionAccountScope[]
    }>[]
  ): Promise<EvmTransactionMonitorResult> {
    const results = await Promise.all(entries.map(entry => entry.monitor.poll(entry.scopes)))
    const result = Object.freeze({
      checked: results.reduce((sum, item) => sum + item.checked, 0),
      applied: results.reduce((sum, item) => sum + item.applied, 0),
      unchanged: results.reduce((sum, item) => sum + item.unchanged, 0),
      errors: results.reduce((sum, item) => sum + item.errors, 0)
    })
    if (result.errors > 0) {
      console.warn(`[EVM Transaction Monitor] ${result.errors} observation(s) failed`)
    }
    if (result.applied > 0) {
      this.ports.notifyActivityUpdated()
    }
    this.consecutiveFailurePolls = result.errors > 0 ? this.consecutiveFailurePolls + 1 : 0
    if (result.checked > 0 || result.errors > 0) {
      const delayInMinutes =
        result.errors > 0
          ? Math.min(
              POLL_DELAY_MINUTES * 2 ** this.consecutiveFailurePolls,
              MAXIMUM_FAILURE_DELAY_MINUTES
            )
          : POLL_DELAY_MINUTES
      this.nextPollAt = Date.now() + delayInMinutes * 60_000
      await this.ports.scheduleEvmMonitorAlarm({
        delayInMinutes
      })
    } else {
      this.nextPollAt = 0
      await this.ports.clearEvmMonitorAlarm()
    }
    return result
  }
}

export function createEvmChainMonitor(ports: ChainHostPorts): BackgroundEvmTransactionMonitor {
  return new BackgroundEvmTransactionMonitor(
    ports.readEvmMonitorNetworks() as readonly EvmNetworkConfig[],
    ports
  )
}
