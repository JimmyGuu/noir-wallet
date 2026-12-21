import type { Account, ChainAccount } from '@/core/accounts/domain'
import type { AccountRef, DAppManager } from '@/core/dapp/dapp-manager'
import {
  NativeTransferProviderError,
  parseNativeTransferNoParams,
  type NativeTransferDAppRuntimeMethod
} from '@/core/dapp/native-transfer-provider'
import type { KeyDomainId, KeyDomainSource } from '@/core/keyring/domain'
import type { PreparedSigningCommand, SigningCommandId, SigningResult } from '@/core/keyring/ports'
import type { SigningInteraction } from '@/infrastructure/keyring/multichain/signing-adapter-common'
import type { DAppHandler } from './dapp-handler'
import type { DAppChainAccountDescriptor } from './dapp-chain-account-catalog'
import {
  activeDAppSessionAccountMatches,
  selectDAppSessionAccounts,
  type DAppSessionAccountProposal,
  type DAppSessionAccountSelection
} from './dapp-session-accounts'

export interface ActiveNativeTransferContext {
  readonly chainAccount: ChainAccount
  readonly accountIndex: Account['accountIndex']
  readonly keyDomainSource: KeyDomainSource
  readonly publicKey?: string
}

export interface NativeTransferDAppApprovalPort {
  readonly requestExternalApproval: (
    origin: string,
    action: string,
    data?: unknown
  ) => Promise<{
    readonly approved: boolean
    readonly requestId: string
    readonly selectedIds?: readonly string[]
  }>
  readonly broadcastProviderEvent: (
    origin: string,
    chainId: 'solana' | 'near',
    eventName: 'accountsChanged' | 'networkChanged' | 'accountCapabilitiesChanged',
    data: unknown
  ) => Promise<void>
  readonly cancelPendingApprovals: (origin: string, chainId: 'solana' | 'near') => number
}

export interface BackgroundNativeTransferDAppHandlerOptions<
  Context extends ActiveNativeTransferContext = ActiveNativeTransferContext
> {
  readonly providerId: 'solana' | 'near'
  readonly familyName: 'Solana' | 'NEAR'
  readonly chainId: string
  readonly chainName: string
  readonly iconChain: string
  readonly connectApprovalAction: 'solanaConnect' | 'nearConnect'
  readonly manager: Pick<
    DAppManager,
    | 'getAllConnections'
    | 'getChainAuthorization'
    | 'getAuthorizationRevision'
    | 'removeChainAuthorization'
    | 'setChainAuthorizedAccounts'
  >
  readonly approval: NativeTransferDAppApprovalPort
  readonly loadActiveContext: () => Promise<Context | null>
  readonly listAccounts?: () => Promise<readonly DAppChainAccountDescriptor[]>
  readonly hasUnlockSession: () => Promise<boolean>
  readonly runActiveOperation: <T>(operation: () => Promise<T>) => Promise<T>
  readonly parseAddress: (value: string) => string
}

export interface NativeTransferDAppRequest {
  readonly method: NativeTransferDAppRuntimeMethod
  readonly params?: readonly unknown[]
}

export interface NativeTransferDAppTabInfo {
  readonly title?: string
  readonly favIconUrl?: string
  readonly pageUrl?: string
}

interface ActiveDAppAccount<
  Context extends ActiveNativeTransferContext = ActiveNativeTransferContext
> {
  readonly context: Context
  readonly reference: { readonly walletId: KeyDomainId; readonly accountId: string }
  readonly address: string
  readonly publicKey?: string
}

export type AuthorizedNativeAccount<
  Context extends ActiveNativeTransferContext = ActiveNativeTransferContext
> = ActiveDAppAccount<Context> & { readonly authorizationRevision: number }

export interface NativeDAppSigningOptions<
  Context extends ActiveNativeTransferContext,
  Action extends string
> {
  readonly native: Pick<
    BackgroundNativeTransferDAppHandler,
    | 'request'
    | 'notifyAccountsChanged'
    | 'prepareSessionAccountSelection'
    | 'resolveSessionAccountSelection'
    | 'getSessionAccounts'
  >
  readonly network: { readonly chainId: string; readonly displayName: string }
  readonly loadAuthorizedAccount: (origin: string) => Promise<AuthorizedNativeAccount<Context>>
  readonly requestApproval: (
    origin: string,
    action: Action,
    data: unknown
  ) => ReturnType<DAppHandler['requestExternalApproval']>
  readonly runActiveOperation: BackgroundNativeTransferDAppHandlerOptions['runActiveOperation']
  readonly signer: {
    confirm(
      walletId: KeyDomainId,
      commandId: SigningCommandId,
      signal: undefined,
      interaction: SigningInteraction
    ): Promise<SigningResult>
    cancel(walletId: KeyDomainId, commandId: SigningCommandId): Promise<void>
  }
}

function accountRefsEqual(left: AccountRef, right: AccountRef): boolean {
  return left.walletId === right.walletId && left.accountId === right.accountId
}

function activeAccountsEqual(left: ActiveDAppAccount, right: ActiveDAppAccount): boolean {
  return (
    accountRefsEqual(left.reference, right.reference) &&
    left.context.chainAccount.id === right.context.chainAccount.id &&
    left.context.chainAccount.scope.chainId === right.context.chainAccount.scope.chainId &&
    left.context.accountIndex === right.context.accountIndex &&
    left.context.publicKey === right.context.publicKey &&
    left.address === right.address &&
    left.publicKey === right.publicKey
  )
}

export function assertNativeAuthorization(
  active: AuthorizedNativeAccount,
  current: AuthorizedNativeAccount
) {
  if (
    !activeAccountsEqual(active, current) ||
    active.authorizationRevision !== current.authorizationRevision
  )
    throw new NativeTransferProviderError(
      4100,
      'The active account or authorization changed. Review the request again.'
    )
}

export async function confirmNativeDAppSigning<Action extends string>(
  options: NativeDAppSigningOptions<ActiveNativeTransferContext, Action>,
  active: AuthorizedNativeAccount,
  prepared: PreparedSigningCommand,
  request: {
    origin: string
    tabInfo: NativeTransferDAppTabInfo
    action: Action
    matchesSigner: boolean
    inActiveOperation?: boolean
  }
) {
  const { walletId } = active.reference
  const { origin, tabInfo, action } = request
  const { chainId, operation, summary, payloadFingerprint, expiresAt, commandId } = prepared
  const validate = async () => {
    assertNativeAuthorization(active, await options.loadAuthorizedAccount(origin))
    if (!Number.isSafeInteger(expiresAt) || Date.now() >= expiresAt)
      throw new NativeTransferProviderError(4100, 'The signing request expired. Review it again.')
  }
  let confirmed = false
  try {
    if (
      !request.matchesSigner ||
      chainId !== options.network.chainId ||
      chainId !== active.context.chainAccount.scope.chainId ||
      summary.review.level === 'blocked' ||
      summary.chainId !== chainId ||
      summary.operation !== operation
    )
      throw new NativeTransferProviderError(
        4100,
        'The signing review does not match the active account or chain.'
      )
    await validate()
    const decision = await options.requestApproval(origin, action, {
      chainName: options.network.displayName,
      review: { chainId, operation, summary, payloadFingerprint, expiresAt },
      ...(tabInfo.favIconUrl === undefined ? {} : { favicon: tabInfo.favIconUrl }),
      ...(tabInfo.pageUrl === undefined ? {} : { faviconPageUrl: tabInfo.pageUrl })
    })
    if (!decision.approved)
      throw new NativeTransferProviderError(4001, `User rejected the ${operation} request.`)
    const confirm = async () => {
      try {
        await validate()
      } catch (error) {
        await decision.reportSigningFailure?.(error)
        throw error
      }
      const result = await options.signer.confirm(walletId, commandId, undefined, {
        origin,
        ...decision.signingHost,
        validate
      })
      confirmed = true
      await validate()
      return result
    }
    return await (request.inActiveOperation ? confirm() : options.runActiveOperation(confirm))
  } finally {
    if (!confirmed) await options.signer.cancel(walletId, commandId).catch(() => {})
  }
}

export class BackgroundNativeTransferDAppHandler<
  Context extends ActiveNativeTransferContext = ActiveNativeTransferContext
> {
  constructor(private readonly options: BackgroundNativeTransferDAppHandlerOptions<Context>) {}

  async loadAuthorizedAccount(origin: string): Promise<AuthorizedNativeAccount<Context>> {
    const active = await this.requireUnlockedActiveAccount()
    const { manager, chainId, familyName } = this.options
    const authorizationRevision = await manager.getAuthorizationRevision(origin)
    const authorization = await manager.getChainAuthorization(origin, chainId)
    if (
      !authorization?.accounts.some(account => accountRefsEqual(account, active.reference)) ||
      authorizationRevision !== (await manager.getAuthorizationRevision(origin))
    ) {
      throw new NativeTransferProviderError(4100, `This site is not authorized for ${familyName}.`)
    }
    return Object.freeze({ ...active, authorizationRevision })
  }

  async request(
    request: NativeTransferDAppRequest,
    origin: string,
    tabInfo: NativeTransferDAppTabInfo
  ): Promise<unknown> {
    switch (request.method) {
      case 'connect': {
        const account = await this.authorizeAccount(origin, tabInfo, request.params, true)
        return Object.freeze({
          address: account.address,
          ...(account.publicKey === undefined ? {} : { publicKey: account.publicKey })
        })
      }
      case 'requestAccounts':
        await this.authorizeAccount(origin, tabInfo, request.params)
        return this.getAccounts(origin)
      case 'getAccounts':
        parseNativeTransferNoParams(request.params)
        return this.getAccounts(origin)
      case 'disconnect':
        parseNativeTransferNoParams(request.params)
        await this.options.runActiveOperation(async () => {
          await this.options.manager.removeChainAuthorization(origin, this.options.chainId)
          this.options.approval.cancelPendingApprovals(origin, this.options.providerId)
          await this.options.approval
            .broadcastProviderEvent(origin, this.options.providerId, 'accountsChanged', [])
            .catch(() => {})
        })
        return null
    }
  }

  async notifyAccountsChanged(origin?: string): Promise<void> {
    const connections = await this.options.manager.getAllConnections()
    const matching = connections.filter(
      connection =>
        (origin === undefined || connection.origin === origin) &&
        connection.chainAuthorizations?.some(item => item.chainId === this.options.chainId)
    )
    if (matching.length === 0) return
    await Promise.all(
      matching.map(async connection => {
        const accounts = await this.getAccounts(connection.origin).catch(() => [])
        await this.options.approval
          .broadcastProviderEvent(
            connection.origin,
            this.options.providerId,
            'accountsChanged',
            accounts
          )
          .catch(() => {})
      })
    )
  }

  async prepareSessionAccountSelection(origin: string): Promise<DAppSessionAccountProposal> {
    const active = await this.requireUnlockedActiveAccount()
    const existing = await this.options.manager.getChainAuthorization(origin, this.options.chainId)
    const available = await this.listAvailableAccounts(active)
    const accounts = available.map(item =>
      Object.freeze({
        ...item,
        required: accountRefsEqual(item.reference, active.reference)
      })
    )
    return Object.freeze({
      chainId: this.options.chainId,
      chainName: this.options.chainName,
      iconChain: this.options.iconChain,
      accounts: Object.freeze(accounts),
      preselectedIds: Object.freeze(
        accounts
          .filter(
            item =>
              item.required ||
              existing?.accounts.some(account => accountRefsEqual(account, item.reference))
          )
          .map(item => item.id)
      ),
      activeReference: active.reference,
      activeAddress: active.address
    })
  }

  async resolveSessionAccountSelection(
    proposal: DAppSessionAccountProposal,
    selectedIds: readonly string[]
  ): Promise<DAppSessionAccountSelection> {
    const current = await this.requireUnlockedActiveAccount()
    if (!activeDAppSessionAccountMatches(proposal, current)) {
      throw new NativeTransferProviderError(
        4100,
        `The active ${this.options.familyName} account changed. Review the connection request again.`
      )
    }
    return selectDAppSessionAccounts(proposal, selectedIds)
  }

  async getSessionAccounts(origin: string): Promise<readonly string[]> {
    return this.getAccounts(origin)
  }

  private async loadActiveAccount(): Promise<ActiveDAppAccount<Context>> {
    const context = await this.options.loadActiveContext()
    if (!context || context.chainAccount.identity.kind !== 'account-identifier') {
      throw new NativeTransferProviderError(
        4100,
        `The active wallet has no ${this.options.familyName} account.`
      )
    }
    return Object.freeze({
      context,
      reference: Object.freeze({
        walletId: context.chainAccount.scope.keyDomainId,
        accountId: context.chainAccount.scope.accountId
      }),
      address: this.options.parseAddress(context.chainAccount.identity.value),
      ...(context.publicKey === undefined ? {} : { publicKey: context.publicKey })
    })
  }

  private async requireUnlockedActiveAccount(): Promise<ActiveDAppAccount<Context>> {
    if (!(await this.options.hasUnlockSession())) {
      throw new NativeTransferProviderError(4100, 'Unlock Noir Wallet before connecting this site.')
    }
    return this.loadActiveAccount()
  }

  private async listAvailableAccounts(
    active: ActiveDAppAccount
  ): Promise<readonly DAppChainAccountDescriptor[]> {
    const listed = (await this.options.listAccounts?.()) ?? []
    const activeDescriptor = listed.find(item => accountRefsEqual(item.reference, active.reference))
    const current =
      activeDescriptor ??
      Object.freeze({
        id: JSON.stringify([active.reference.walletId, active.reference.accountId]),
        label: 'Current account',
        reference: active.reference,
        address: active.address
      })
    return Object.freeze([
      current,
      ...listed.filter(item => !accountRefsEqual(item.reference, active.reference))
    ])
  }

  private async getAccounts(origin: string): Promise<readonly string[]> {
    try {
      const active = await this.requireUnlockedActiveAccount()
      const authorization = await this.options.manager.getChainAuthorization(
        origin,
        this.options.chainId
      )
      if (!authorization) return Object.freeze([])
      const available = await this.listAvailableAccounts(active)
      if (this.options.providerId === 'solana') {
        await this.options.approval
          .broadcastProviderEvent(
            origin,
            'solana',
            'accountCapabilitiesChanged',
            available
              .filter(item =>
                authorization.accounts.some(account => accountRefsEqual(account, item.reference))
              )
              .map(item => ({
                address: item.address,
                signMessage: item.messageSigningSupported === true
              }))
          )
          .catch(() => {})
      }
      return Object.freeze([
        ...new Set(
          available
            .filter(item =>
              authorization.accounts.some(account => accountRefsEqual(account, item.reference))
            )
            .map(item => item.address)
        )
      ])
    } catch {
      return Object.freeze([])
    }
  }

  private async authorizeAccount(
    origin: string,
    tabInfo: NativeTransferDAppTabInfo,
    params?: readonly unknown[],
    forceReview = false
  ): Promise<ActiveDAppAccount> {
    parseNativeTransferNoParams(params)
    const active = await this.requireUnlockedActiveAccount()
    const existing = await this.options.manager.getChainAuthorization(origin, this.options.chainId)
    if (
      !forceReview &&
      existing?.accounts.some(account => accountRefsEqual(account, active.reference))
    ) {
      return active
    }
    const available = await this.listAvailableAccounts(active)
    const preselectedIds = available
      .filter(
        item =>
          accountRefsEqual(item.reference, active.reference) ||
          existing?.accounts.some(account => accountRefsEqual(account, item.reference))
      )
      .map(item => item.id)
    const decision = await this.options.approval.requestExternalApproval(
      origin,
      this.options.connectApprovalAction,
      {
        chainId: this.options.chainId,
        chainName: this.options.chainName,
        address: active.address,
        accounts: available.map(item => ({
          id: item.id,
          label: item.label,
          address: item.address,
          required: accountRefsEqual(item.reference, active.reference)
        })),
        preselectedIds,
        ...(tabInfo.favIconUrl === undefined ? {} : { favicon: tabInfo.favIconUrl }),
        ...(tabInfo.pageUrl === undefined ? {} : { faviconPageUrl: tabInfo.pageUrl })
      }
    )
    if (!decision.approved) {
      throw new NativeTransferProviderError(4001, 'User rejected the connection request.')
    }
    return this.options.runActiveOperation(async () => {
      const current = await this.requireUnlockedActiveAccount()
      if (!activeAccountsEqual(current, active)) {
        throw new NativeTransferProviderError(
          4100,
          `The active ${this.options.familyName} account changed. Review the connection request again.`
        )
      }
      const selectedIds = decision.selectedIds ?? preselectedIds
      const chosen = available.filter(item => selectedIds.includes(item.id))
      if (!chosen.some(item => accountRefsEqual(item.reference, current.reference))) {
        throw new NativeTransferProviderError(
          4100,
          `The active ${this.options.familyName} account must remain authorized.`
        )
      }
      await this.options.manager.setChainAuthorizedAccounts(
        origin,
        tabInfo,
        this.options.chainId,
        chosen.map(item => item.reference),
        current.reference
      )
      return current
    })
  }
}
