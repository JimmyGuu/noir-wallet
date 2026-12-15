import { hasExactRuntimeKeys } from '@/lib/runtime-message-security'
import { accountContextTransition } from '../../account/account-context-transition'
import { rehydrateWalletStore, useWalletStore } from '@/store/wallet-store'
import { isZcashHardwareKeySource } from '@/core/wallet/hardware-wallet-data'
import { assertActiveBackgroundAccountScope } from './zcash-account-operations'
import { getZcashChainId } from '@/core/chains/registry'
import { DEFAULT_NETWORK } from '@/lib/runtime-network'
import { backgroundZcashWalletRuntime } from './zcash-wallet-runtime'
import { credentialSession } from '../../wallet/session/credential-session'
import { getVotingErrorCode, parseBallotDecisions, validateVotingDecisions } from '@/lib/voting'
import { TimeoutError } from '@/lib/async-utils'
import { WalletSyncNotIdleError, withTxSyncPause } from './sync-scheduler'
import type { MessageHandlers } from '../../message-dispatch'
import type { BackgroundMultichainRuntime } from '../shared/multichain-runtime'
import type { createZcashAccountOperations } from './zcash-account-operations'

type Dependencies = Pick<
  ReturnType<typeof createZcashAccountOperations>,
  'prepareWalletCoreForTx'
> & {
  multichainRuntime: Pick<BackgroundMultichainRuntime, 'accountNetworksCoordinator'>
}

type VotingFailureStage = 'account-context' | 'sync-idle' | 'wallet-ready' | 'credential' | 'worker'

export function createZcashVotingHandlers({
  multichainRuntime,
  prepareWalletCoreForTx
}: Dependencies) {
  return {
    'network/voting|run|zcash'(message, _sender, sendResponse) {
      const action = message.action
      const actions = new Set([
        'discoverRounds',
        'checkEligibility',
        'roundStatus',
        'prepareRound',
        'roundProposals',
        'submitDelegation',
        'submitBallot',
        'resumeRound'
      ])
      const readActions = new Set(['discoverRounds', 'roundStatus', 'roundProposals'])
      const roundActions = new Set([...actions].filter(value => value !== 'discoverRounds'))
      const expectedKeys =
        action === 'discoverRounds'
          ? ['type', 'action', 'walletId', 'accountId']
          : action === 'submitBallot'
            ? ['type', 'action', 'walletId', 'accountId', 'roundId', 'decisions']
            : ['type', 'action', 'walletId', 'accountId', 'roundId']
      if (
        typeof action !== 'string' ||
        !actions.has(action) ||
        !hasExactRuntimeKeys(message, expectedKeys) ||
        typeof message.walletId !== 'string' ||
        message.walletId.length === 0 ||
        typeof message.accountId !== 'string' ||
        message.accountId.length === 0 ||
        (roundActions.has(action) &&
          (typeof message.roundId !== 'string' ||
            message.roundId.length === 0 ||
            message.roundId.length > 256 ||
            /[\u0000-\u001f\u007f-\u009f]/.test(message.roundId)))
      ) {
        sendResponse({ success: false, error: 'Invalid Zcash voting request' })
        return true
      }

      const startedAt = __DEBUG_LOGS__ ? performance.now() : null
      let stage: VotingFailureStage = 'account-context'
      void accountContextTransition
        .runActiveOperation(async () => {
          await rehydrateWalletStore()
          const state = useWalletStore.getState()
          const walletId = state.currentWalletId
          const accountId = state.currentAccountId
          if (!walletId || !accountId) throw new Error('Select an active Zcash account')
          if (message.walletId !== walletId || message.accountId !== accountId) {
            throw new Error('Active account changed. Review this action again.')
          }
          const wallet = state.getWallet(walletId)
          if (!wallet || isZcashHardwareKeySource(wallet.keySource)) {
            throw new Error('Voting requires a software wallet')
          }
          await assertActiveBackgroundAccountScope(walletId, accountId)
          const account = wallet.accounts.find(candidate => candidate.id === accountId)
          if (!account) throw new Error('Active Zcash account is unavailable')
          const catalog = await multichainRuntime.accountNetworksCoordinator.readCatalog()
          const activeAccount = catalog?.accounts.find(
            candidate => candidate.active && candidate.accountId === accountId
          )
          if (
            !activeAccount ||
            activeAccount.walletId !== walletId ||
            activeAccount.walletSource.kind !== 'software' ||
            !activeAccount.networks.some(
              network => network.chainId === getZcashChainId(DEFAULT_NETWORK)
            )
          ) {
            throw new Error('The active account does not support Zcash voting')
          }

          const readyReadCore = readActions.has(action)
            ? backgroundZcashWalletRuntime.getReadyAccountCore(walletId, accountId)
            : null
          const execute = async (core: NonNullable<typeof readyReadCore>) => {
            const roundId = message.roundId as string
            switch (action) {
              case 'discoverRounds':
                stage = 'worker'
                return core.voting('voting.discoverRounds', {})
              case 'checkEligibility':
                stage = 'worker'
                return core.voting('voting.checkEligibility', { roundId })
              case 'roundStatus':
                stage = 'worker'
                return core.voting('voting.roundStatus', { roundId })
              case 'prepareRound':
                stage = 'worker'
                return core.voting('voting.prepareRound', { roundId })
              case 'roundProposals':
                stage = 'worker'
                return core.voting('voting.roundProposals', { roundId })
              case 'submitDelegation': {
                stage = 'credential'
                const binding = await credentialSession.getCredentialBinding(walletId)
                stage = 'worker'
                return core.voting('voting.submitDelegation', {
                  roundId,
                  credentialGenerationId: binding.credentialGenerationId,
                  globalUnlockEpoch: binding.globalUnlockEpoch
                })
              }
              case 'submitBallot': {
                stage = 'worker'
                const decisions = parseBallotDecisions(message.decisions)
                if (!decisions) throw new Error('Invalid Zcash voting request')
                validateVotingDecisions(
                  await core.voting('voting.roundProposals', { roundId }),
                  decisions
                )
                return core.voting('voting.submitBallot', { roundId, decisions })
              }
              case 'resumeRound':
                stage = 'worker'
                return core.voting('voting.resumeRound', { roundId })
              default:
                throw new Error('Invalid Zcash voting request')
            }
          }
          if (readyReadCore) {
            if (!(await credentialSession.hasUnlockSession())) {
              throw new Error('Wallet locked and no attested credential session is available')
            }
            return execute(readyReadCore)
          }
          stage = 'sync-idle'
          return withTxSyncPause(walletId, async () => {
            stage = 'wallet-ready'
            return execute(await prepareWalletCoreForTx(walletId, accountId))
          })
        })
        .then(result => sendResponse({ success: true, result }))
        .catch(error => {
          if (startedAt !== null) {
            const code =
              getVotingErrorCode(error) ??
              (error instanceof WalletSyncNotIdleError
                ? 'SYNC_BUSY'
                : error instanceof TimeoutError
                  ? 'TIMEOUT'
                  : 'UNKNOWN')
            console.error(
              `[Zcash Voting] Background failed action=${action} stage=${stage} code=${code} elapsedMs=${Math.round(performance.now() - startedAt)}`
            )
          }
          sendResponse({
            success: false,
            error: error instanceof Error ? error.message : 'Zcash voting request failed'
          })
        })
      return true
    }
  } satisfies MessageHandlers
}
