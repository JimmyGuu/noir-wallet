import { useEffect, useRef, useState } from 'react'
import { NoirApiError } from '@/services/noir-api-client'
import { useSettingsStore } from '@/store/settings-store'
import { gasStationApi } from '../api/endpoints'
import { confirmWithGasStation } from './confirm'
import { defaultGasPayer, supportsGasStation } from './dispatch'
import { openEvmGasStationReview, type GasStationReview } from './evm'
import { GasRequestStopped, gasStationErrorMessage, requestGasThenContinue } from './request-gas'

export function useGasStationPayment(input: {
  readonly active: boolean
  readonly intentKey: string
  readonly chainId: string
}) {
  const [payer, setPayerState] = useState<'token' | 'station'>('token')
  const [review, setReview] = useState<GasStationReview | null>(null)
  const [fundingPhase, setFundingPhase] = useState<'funding' | 'submitting' | null>(null)
  const [fundingStatus, setFundingStatus] = useState<string | null>(null)
  const [settingsHydrated, setSettingsHydrated] = useState(() =>
    useSettingsStore.persist.hasHydrated()
  )
  const priorityUse = useSettingsStore(state => state.gasStationPriorityUse)
  const fundingAbort = useRef<AbortController | null>(null)
  const gasKey = useRef<{ payload: string; key: string } | null>(null)
  const intentKey = useRef(input.intentKey)
  intentKey.current = input.intentKey
  const reviewRef = useRef(review)
  reviewRef.current = review
  const userPayer = useRef<'token' | 'station' | null>(null)
  const supported = supportsGasStation({ chainId: input.chainId })

  const dismiss = () => {
    fundingAbort.current?.abort()
    setReview(null)
  }
  const setPayer = (next: 'token' | 'station') => {
    userPayer.current = next
    setPayerState(next)
  }
  useEffect(() => {
    if (useSettingsStore.persist.hasHydrated()) {
      setSettingsHydrated(true)
      return
    }
    void useSettingsStore.persist.rehydrate()
    return useSettingsStore.persist.onFinishHydration(() => {
      setSettingsHydrated(true)
    })
  }, [])
  useEffect(() => {
    if (input.active) return
    userPayer.current = null
    dismiss()
  }, [input.active])
  useEffect(() => {
    if (!review || review.intentKey === input.intentKey) return
    dismiss()
  }, [input.intentKey, review])
  useEffect(() => {
    if (!supported) {
      setPayerState('token')
      return
    }
    if (userPayer.current) {
      setPayerState(userPayer.current)
      return
    }
    if (!settingsHydrated) {
      setPayerState('token')
      return
    }
    setPayerState(defaultGasPayer({ priority: priorityUse, supported: true }))
  }, [priorityUse, settingsHydrated, supported, input.active])
  useEffect(() => () => fundingAbort.current?.abort(), [])

  const openReview = (draft: Parameters<typeof openEvmGasStationReview>[0]) => {
    if (!supportsGasStation({ chainId: draft.chainId })) {
      return { ok: false as const, error: 'Gas Station is unavailable on this chain' }
    }
    const opened = openEvmGasStationReview(draft)
    if (opened.ok) {
      reviewRef.current = opened.review
      setReview(opened.review)
    }
    return opened
  }
  const fund = async (request: {
    readonly review: GasStationReview
    readonly feeKey: string
    readonly continue: () => Promise<void>
    readonly describeError: (cause: unknown) => string
  }) => {
    if (request.review.intentKey !== intentKey.current || fundingAbort.current) return
    if (request.review.feeKey !== request.feeKey) {
      return { error: 'The transaction changed. Refresh the Gas Station quote.' }
    }
    const payload = JSON.stringify({
      chain: request.review.chain,
      recipient: request.review.sourceAddress,
      amount: request.review.feeRaw
    })
    if (gasKey.current?.payload !== payload) {
      gasKey.current = { payload, key: crypto.randomUUID() }
    }
    const key = gasKey.current.key
    const controller = new AbortController()
    fundingAbort.current = controller
    setFundingPhase('funding')
    setFundingStatus('PENDING')
    try {
      await requestGasThenContinue({
        api: gasStationApi,
        request: {
          chain: request.review.chain,
          recipient: request.review.sourceAddress,
          amount: request.review.feeRaw
        },
        idempotencyKey: key,
        signal: controller.signal,
        onStatus: status => {
          if (controller.signal.aborted) return
          setFundingStatus(status)
          if (status === 'SETTLED') setFundingPhase('submitting')
        },
        continue: async () => {
          setFundingPhase('submitting')
          await request.continue()
        }
      })
      if (gasKey.current?.key === key) gasKey.current = null
      setReview(null)
      return { error: null }
    } catch (cause) {
      if (controller.signal.aborted) return { error: null }
      const replaceKey =
        cause instanceof GasRequestStopped || (cause instanceof NoirApiError && cause.code === 2004)
      if (replaceKey && gasKey.current?.key === key) gasKey.current = null
      return {
        error:
          cause instanceof GasRequestStopped || cause instanceof NoirApiError
            ? gasStationErrorMessage(cause)
            : request.describeError(cause)
      }
    } finally {
      if (fundingAbort.current === controller) fundingAbort.current = null
      setFundingPhase(null)
      setFundingStatus(null)
    }
  }
  const confirm = (request: {
    readonly feeKey: string
    readonly draft?: Parameters<typeof openEvmGasStationReview>[0]
    readonly continue: () => Promise<void>
    readonly describeError: (cause: unknown) => string
  }) =>
    confirmWithGasStation({
      payer,
      chainId: input.chainId,
      review: reviewRef.current,
      openReview,
      draft: request.draft,
      fund,
      feeKey: request.feeKey,
      continue: request.continue,
      describeError: request.describeError
    })

  return {
    payer,
    setPayer,
    review,
    fundingPhase,
    fundingStatus,
    openReview,
    fund,
    confirm,
    dismiss
  }
}
