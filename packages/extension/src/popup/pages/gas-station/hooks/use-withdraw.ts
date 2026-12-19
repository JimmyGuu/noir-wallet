import { useCallback, useEffect, useRef, useState } from 'react'
import type { CreateWithdrawalRequest, Withdrawal, Submission } from '../api/endpoints'
import { gasStationApi } from '../api/endpoints'

export type WithdrawalIntent = Pick<
  CreateWithdrawalRequest,
  'chain' | 'token' | 'recipient' | 'amount'
>
const TERMINAL = new Set(['SETTLED', 'RELEASED', 'REJECTED'])
// Chrome does not provide MessageSender.documentId for every extension popup.
const pageId = crypto.randomUUID()
class WithdrawalCommandError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean
  ) {
    super(message)
  }
}
async function command(
  action: 'prepare' | 'recover' | 'confirm' | 'cancel' | 'dismiss',
  fields: Record<string, unknown>
) {
  let response: unknown
  try {
    response = await chrome.runtime.sendMessage({
      type: 'GAS_STATION_WITHDRAWAL',
      pageId,
      action,
      ...fields
    })
  } catch {
    throw new WithdrawalCommandError('Withdrawal result unknown. Retry the same withdrawal.', true)
  }
  if (!response || typeof response !== 'object' || !('result' in response))
    throw new WithdrawalCommandError(
      response &&
        typeof response === 'object' &&
        'error' in response &&
        typeof response.error === 'string'
        ? response.error
        : 'Withdrawal unavailable',
      (!!response &&
        typeof response === 'object' &&
        'retryable' in response &&
        response.retryable === true) ||
        !response
    )
  return response.result
}

export function useWithdraw(scope: string | null, enabled: boolean, onUpdate?: () => void) {
  const [review, setReview] = useState<{ id: string; intent: WithdrawalIntent } | null>(null)
  const [submission, setSubmission] = useState<Submission | null>(null)
  const [withdrawal, setWithdrawal] = useState<Withdrawal | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [retryPending, setRetryPending] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [startedAt, setStartedAt] = useState(0)
  const inFlight = useRef(false)
  const onUpdateRef = useRef(onUpdate)
  onUpdateRef.current = onUpdate
  const reviewId = useRef<string | null>(null)
  const activeScope = useRef(scope)
  const enabledRef = useRef(enabled)
  activeScope.current = scope
  enabledRef.current = enabled
  const prepare = useCallback(
    async (intent: WithdrawalIntent) => {
      if (!scope || !enabled || inFlight.current || reviewId.current || submission) return
      inFlight.current = true
      setBusy(true)
      setError(null)
      try {
        const value = (await command('prepare', { intent })) as {
          id: string
          intent: WithdrawalIntent
        }
        if (activeScope.current !== scope || !enabledRef.current) {
          void command('cancel', { id: value.id }).catch(() => {})
          return
        }
        reviewId.current = value.id
        setReview(value)
      } catch (cause) {
        if (activeScope.current === scope && enabledRef.current) {
          try {
            const recovered = await command('recover', {})
            if (activeScope.current !== scope || !enabledRef.current) return
            if (recovered && typeof recovered === 'object' && 'submission' in recovered) {
              const value = recovered.submission as Submission
              setSubmission(value)
              void command('dismiss', {
                id: (recovered as unknown as { recoveryId: string }).recoveryId
              }).catch(() => {})
              setStartedAt(Date.now())
              setAttempt(0)
              onUpdateRef.current?.()
              return
            }
            if (recovered && typeof recovered === 'object' && 'id' in recovered) {
              const value = recovered as { id: string; intent: WithdrawalIntent }
              reviewId.current = value.id
              setReview(value)
              setRetryPending(true)
              return
            }
          } catch {
            // Keep the previous submission error if recovery is unavailable.
          }
        }
        setError(cause instanceof Error ? cause.message : 'Withdrawal unavailable')
      } finally {
        inFlight.current = false
        setBusy(false)
      }
    },
    [scope, enabled, submission]
  )
  const cancel = useCallback(() => {
    const id = reviewId.current
    reviewId.current = null
    setReview(null)
    setRetryPending(false)
    if (id && !inFlight.current) void command('cancel', { id }).catch(() => {})
  }, [])
  const confirm = useCallback(async () => {
    if (inFlight.current || submission) return
    const id = review?.id
    if (!id || !scope || !enabled) {
      setError('Withdrawal review is unavailable. Reopen the withdrawal and try again.')
      return
    }
    // The review visible to the user is the authority for this click; a stale
    // ref must never turn a confirmation into an unreported no-op.
    reviewId.current = id
    inFlight.current = true
    setBusy(true)
    setError(null)
    try {
      setRetryPending(true)
      const result = (await command('confirm', { id })) as Submission
      if (activeScope.current !== scope || !enabledRef.current) return
      reviewId.current = null
      setRetryPending(false)
      setReview(null)
      setSubmission(result)
      void command('dismiss', { id }).catch(() => {})
      setWithdrawal(null)
      setStartedAt(Date.now())
      setAttempt(0)
      onUpdateRef.current?.()
    } catch (cause) {
      if (activeScope.current === scope) {
        if (cause instanceof WithdrawalCommandError && cause.retryable) {
          try {
            const recovered = await command('recover', {})
            if (activeScope.current !== scope || !enabledRef.current) return
            if (recovered && typeof recovered === 'object' && 'submission' in recovered) {
              const value = recovered.submission as Submission
              reviewId.current = null
              setReview(null)
              setRetryPending(false)
              setSubmission(value)
              void command('dismiss', {
                id: (recovered as unknown as { recoveryId: string }).recoveryId
              }).catch(() => {})
              setStartedAt(Date.now())
              setAttempt(0)
              onUpdateRef.current?.()
              return
            }
            if (recovered && typeof recovered === 'object' && 'id' in recovered) {
              const value = recovered as { id: string; intent: WithdrawalIntent }
              reviewId.current = value.id
              setReview(value)
            }
          } catch {
            /* Keep the review available until recovery is reachable. */
          }
        } else {
          reviewId.current = null
          setReview(null)
          setRetryPending(false)
        }
        setError(cause instanceof Error ? cause.message : 'Withdrawal unavailable')
      }
    } finally {
      inFlight.current = false
      if (activeScope.current === scope) setBusy(false)
    }
  }, [scope, enabled, review, submission])
  useEffect(() => {
    if (!scope || !enabled) return
    let cancelled = false
    void command('recover', {})
      .then(result => {
        if (cancelled || !result || reviewId.current || submission) return
        if (typeof result === 'object' && 'submission' in result) {
          const value = result.submission as Submission
          const recoveryId = (result as unknown as { recoveryId: string }).recoveryId
          setSubmission(value)
          void command('dismiss', { id: recoveryId }).catch(() => {})
          setWithdrawal(null)
          setStartedAt(Date.now())
          setAttempt(0)
          onUpdateRef.current?.()
          return
        }
        const value = result as { id: string; intent: WithdrawalIntent }
        reviewId.current = value.id
        setReview(value)
        setRetryPending(true)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [scope, enabled, submission])
  useEffect(() => {
    cancel()
    setSubmission(null)
    setWithdrawal(null)
    setError(null)
  }, [scope, cancel])
  useEffect(() => {
    if (!scope || !enabled || !submission || (withdrawal && TERMINAL.has(withdrawal.status))) return
    const controller = new AbortController()
    const timer = setTimeout(
      () => {
        void gasStationApi
          .withdrawal(submission.id, controller.signal)
          .then(result => {
            if (controller.signal.aborted) return
            setWithdrawal(result)
            setAttempt(value => value + 1)
            if (TERMINAL.has(result.status)) onUpdateRef.current?.()
          })
          .catch(cause => {
            if (!controller.signal.aborted) {
              setError(cause instanceof Error ? cause.message : 'Unable to refresh withdrawal')
              setAttempt(value => value + 1)
            }
          })
      },
      Date.now() - startedAt > 180_000 ? 15_000 : 2_500
    )
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [scope, enabled, submission, withdrawal, startedAt, attempt])
  useEffect(
    () => () => {
      const id = reviewId.current
      if (id && !inFlight.current) void command('cancel', { id }).catch(() => {})
    },
    [scope]
  )
  const reset = useCallback(() => {
    cancel()
    if (submission)
      void command('recover', {})
        .then(value => {
          if (value && typeof value === 'object' && 'recoveryId' in value)
            void command('dismiss', { id: value.recoveryId as string }).catch(() => {})
        })
        .catch(() => {})
    setSubmission(null)
    setWithdrawal(null)
    setError(null)
  }, [cancel, submission])
  return {
    review,
    submission,
    withdrawal,
    error,
    busy,
    retryPending,
    prepare,
    confirm,
    cancel,
    reset
  }
}
