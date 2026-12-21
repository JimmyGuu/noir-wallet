import { bytesToHex, isAddress } from 'viem'
import type { ChainAccount } from '@/core/accounts/domain'
import {
  canSetupEvmPrivateAccount,
  supportsHardwarePrivateAccount
} from '@/core/chains/evm/execution-capability'
import { createEvmPersonalMessageSummary } from '@/core/keyring/domain/evm-personal-message-summary'
import { hardwareIncognitoPath } from '@/core/wallet/hardware-incognito-path'
import { parseMultiAccountsExport } from '@/core/wallet/hardware-wallet-data'
import {
  privateIdentityKind,
  type EvmIdentityContext
} from '@/infrastructure/chains/evm/evm-account-identity'
import {
  HardwareEvmSigningContextResolver,
  provisionHardwarePrivateAccount
} from '@/infrastructure/keyring/hardware-evm-signing-context'
import { sha256 } from '@/infrastructure/keyring/multichain/signing-adapter-common'
import {
  IndexedDbCredentialRepository,
  IndexedDbStorageV2Repository
} from '@/infrastructure/persistence/repositories'
import { InFlightRequests } from '@/lib/async-utils'
import {
  INCOGNITO_DEVICE_PORT,
  INCOGNITO_DEVICE_ROUTE,
  type IncognitoDeviceRequest,
  type LedgerConfirmedAccount
} from '@/lib/hardware-incognito-device'
import { validateLedgerEvmAccount } from '@/lib/ledger/evm-account-export'
import { isOwnExtensionRouteSender } from '@/lib/runtime-message-security'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import { withUndeletedWalletAccountMetadata } from '@/lib/wallet-metadata-storage'
import type { AccountNetworksCatalog } from './account-networks'
import { credentialSession } from './credential-session'
import { requestKeystoneEvmSignature } from './keystone-evm-message-signing'

const keyring = {
  storageRepository: new IndexedDbStorageV2Repository(),
  credentialRepository: new IndexedDbCredentialRepository(),
  credentials: credentialSession,
  network: DEFAULT_NETWORK
} as const
const identities = new HardwareEvmSigningContextResolver(keyring)
const setups = new InFlightRequests<boolean>()

interface PendingSetup {
  tabId?: number
  port?: chrome.runtime.Port
  connect: (port: chrome.runtime.Port) => void
  cancel: (reason: string) => void
}

const requests = new Map<string, PendingSetup>()
const interrupted = 'Incognito setup was interrupted. Review this action again.'
const expired = 'Incognito setup expired. Review this action again.'

function setupUrl(requestId: string): string {
  return chrome.runtime.getURL(`index.html#${INCOGNITO_DEVICE_ROUTE}?requestId=${requestId}`)
}

export function registerIncognitoDeviceTabLifecycle(): void {
  chrome.tabs.onUpdated.addListener((tabId, change) => {
    if (change.url === undefined) return
    for (const [requestId, item] of requests) {
      if (item.tabId === tabId && change.url !== setupUrl(requestId)) {
        if (!item.port && change.url === 'about:blank') continue
        item.cancel(interrupted)
      }
    }
  })
  chrome.tabs.onRemoved.addListener(tabId => {
    for (const item of requests.values()) {
      if (item.tabId === tabId) item.cancel(interrupted)
    }
  })
  chrome.runtime.onConnect.addListener(port => {
    if (!port.name.startsWith(INCOGNITO_DEVICE_PORT)) return
    const requestId = port.name.slice(INCOGNITO_DEVICE_PORT.length)
    const item = requests.get(requestId)
    const sender = port.sender
    if (
      !item ||
      item.port ||
      item.tabId === undefined ||
      sender?.frameId !== 0 ||
      !isOwnExtensionRouteSender(sender, chrome.runtime.id, INCOGNITO_DEVICE_ROUTE, {
        tabId: item.tabId
      }) ||
      sender.tab?.url !== setupUrl(requestId) ||
      (sender.url?.includes('#') && sender.url !== sender.tab.url)
    ) {
      port.disconnect()
      return
    }
    item.connect(port)
  })
}

export function cancelIncognitoDeviceRequests(reason: string): void {
  for (const item of requests.values()) item.cancel(reason)
}

function requestDevice<Result>(
  request: IncognitoDeviceRequest,
  validate: () => Promise<void>,
  parse: (response: Record<string, unknown>) => Result
): Promise<Result> {
  const requestId = crypto.randomUUID()
  const expiresAt = Date.now() + 5 * 60_000
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => cancel(expired), expiresAt - Date.now())
    const finish = () => {
      requests.delete(requestId)
      clearTimeout(timer)
      item.port?.disconnect()
    }
    const cancel = (reason: string) => {
      if (!requests.has(requestId)) return
      finish()
      reject(new Error(reason))
    }
    const live = () => {
      if (Date.now() >= expiresAt) cancel(expired)
      return requests.has(requestId)
    }
    const submit = async (response: unknown) => {
      if (!live()) return
      try {
        if (
          !response ||
          typeof response !== 'object' ||
          !('kind' in response) ||
          response.kind !== request.kind
        )
          throw new Error('Invalid device response')
        const result = parse(response)
        await validate()
        if (!live()) return
        item.port?.postMessage('accepted')
        finish()
        resolve(result)
      } catch {
        cancel('Unable to verify the Incognito device response')
      }
    }
    const connect = async (port: chrome.runtime.Port) => {
      item.port = port
      port.onDisconnect.addListener(() => cancel(interrupted))
      try {
        if (!live()) return
        await validate()
        if (!live()) return
        const receive = (response: unknown) => {
          if (response === 'keep-alive') return
          port.onMessage.removeListener(receive)
          void submit(response)
        }
        port.onMessage.addListener(receive)
        port.postMessage({ ...request, expiresAt })
      } catch {
        cancel(interrupted)
      }
    }
    const item: PendingSetup = { connect, cancel }
    requests.set(requestId, item)
    const open = async () => {
      await validate()
      if (!live()) return
      const { id } = await chrome.tabs.create({ url: 'about:blank' })
      if (id === undefined) throw new Error('Unable to open Incognito setup')
      item.tabId = id
      if (!live()) {
        await chrome.tabs.remove(id)
        return
      }
      try {
        await chrome.tabs.update(id, { url: setupUrl(requestId) })
      } catch (error) {
        void chrome.tabs.remove(id).catch(() => {})
        throw error
      }
    }
    void open().catch(() => cancel(interrupted))
  })
}

function readLedgerAccount(value: unknown): LedgerConfirmedAccount {
  if (
    !value ||
    typeof value !== 'object' ||
    !('address' in value) ||
    typeof value.address !== 'string' ||
    !('publicKey' in value) ||
    typeof value.publicKey !== 'string'
  ) {
    throw new Error('Invalid Ledger account')
  }
  return validateLedgerEvmAccount({ address: value.address, publicKey: value.publicKey })
}

export async function confirmLedgerIncognito(
  publicPath: string,
  publicAddress: string,
  validate: () => Promise<void>
) {
  if (!isAddress(publicAddress)) throw new Error('Invalid Ledger Public address')
  const incognitoPath = hardwareIncognitoPath(publicPath)
  return requestDevice(
    { kind: 'ledger', publicPath, publicAddress, incognitoPath },
    validate,
    response => {
      const primary = readLedgerAccount(response.primary)
      const incognito = readLedgerAccount(response.incognito)
      if (
        primary.address !== publicAddress.toLowerCase() ||
        incognito.address === primary.address
      ) {
        throw new Error('Ledger account does not match')
      }
      return { ...incognito, derivationPath: incognitoPath }
    }
  )
}

export function requestKeystoneIncognitoExport(validate: () => Promise<void>) {
  return requestDevice({ kind: 'keystone' }, validate, ({ accountExport }) => {
    const parsed = parseMultiAccountsExport(accountExport)
    if (!parsed.capabilities.includes('evm')) throw new Error('Missing Keystone EVM account')
    return parsed.accountExport
  })
}

export function isBoundPrivateMove(
  catalog: AccountNetworksCatalog,
  chainId: string,
  recipient: string,
  withdraw: boolean
) {
  const active = catalog.accounts.find(account => account.active)
  if (!active || !supportsHardwarePrivateAccount(active.walletSource)) return false
  const network = active.networks.find(item => item.chainId === chainId)
  const main = network?.addresses.find(item => item.preferredForReceive)?.value
  const bound = network?.privateExecutionAddress
  return Boolean(
    main && bound && (withdraw ? main : bound).toLowerCase() === recipient.toLowerCase()
  )
}

export const readHardwarePrivateAddress = identities.readPrivateAddress.bind(identities)

async function confirmKeystone(
  account: ChainAccount,
  candidate: { address: string; derivationPath: string; masterFingerprintHex: string },
  validate: () => Promise<void>,
  expiresAt: number
) {
  const bytes = new TextEncoder().encode(
    `Noir Wallet: confirm this Incognito address.\nAddress: ${candidate.address}\nChallenge: ${crypto.randomUUID()}\nExpires: ${new Date(expiresAt).toISOString()}`
  )
  const digestHex = await sha256(bytes)
  await validate()
  await requestKeystoneEvmSignature(
    {
      kind: 'personal-sign',
      messageHex: bytesToHex(bytes),
      address: candidate.address,
      derivationPath: candidate.derivationPath,
      masterFingerprintHex: candidate.masterFingerprintHex
    },
    {
      scope: account.scope,
      expiresAt,
      validate,
      payloadFingerprint: { algorithm: 'sha256', digestHex },
      summary: createEvmPersonalMessageSummary(
        account.scope.chainId,
        candidate.address,
        bytes,
        digestHex
      )
    }
  )
}

async function setup(context: EvmIdentityContext, epoch: string, available: () => boolean) {
  const { chainAccount: account, keyDomainSource } = context
  const { keyDomainId, accountId } = account.scope
  const changed = await provisionHardwarePrivateAccount(keyring, account, {
    epoch,
    available,
    enabled: canSetupEvmPrivateAccount(keyDomainSource, DEFAULT_NETWORK),
    withAccountLock: commit =>
      withUndeletedWalletAccountMetadata(keyDomainId, accountId, DEFAULT_NETWORK, commit),
    confirmLedger: confirmLedgerIncognito,
    scanKeystone: requestKeystoneIncognitoExport,
    confirmKeystone: (candidate, validate, expiresAt) =>
      confirmKeystone(account, candidate, validate, expiresAt)
  })
  if (changed) await chrome.runtime.sendMessage({ type: 'ACCOUNT_CONTEXT_CHANGED' }).catch(() => {})
  return true
}

export async function prepareHardwareIncognito(
  context: EvmIdentityContext,
  available: () => boolean
) {
  if (!available() || privateIdentityKind(context.keyDomainSource) !== 'bound') {
    throw new Error('Incognito is unavailable for this account.')
  }
  const epoch = await credentialSession.getUnlockEpoch()
  if (!epoch) throw new Error('Wallet is locked')
  const { scope } = context.chainAccount
  const key = JSON.stringify([epoch, context.generationId, scope.keyDomainId, scope.accountId])
  return () => setups.get(key) ?? setups.start([key], () => setup(context, epoch, available))
}
