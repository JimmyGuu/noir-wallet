import { useCallback, useEffect, useRef, useState } from 'react'
import type { GasStationApi } from '../api/endpoints'
import { useGasStationBalanceStore, selectGasStationBalance } from '@/store/gas-station-store'

export function useBalance(api: GasStationApi | null, scope: string | null) {
  const sequence = useRef(0)
  const balance = useGasStationBalanceStore(state =>
    scope ? selectGasStationBalance(state, scope) : null
  )
  const [requestState, setRequestState] = useState<{
    scope: string | null
    loading: boolean
    error: unknown
  }>({ scope: null, loading: false, error: null })
  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      if (!api || !scope) return
      const requestId = ++sequence.current
      setRequestState({ scope, loading: true, error: null })
      try {
        const next = await api.balance(signal)
        if (!signal?.aborted && requestId === sequence.current) {
          useGasStationBalanceStore.getState().setBalance(scope, next)
          setRequestState({ scope, loading: false, error: null })
        }
      } catch (error) {
        if (!signal?.aborted && requestId === sequence.current) {
          useGasStationBalanceStore.getState().clear(scope)
          setRequestState({ scope, loading: false, error })
        }
      }
    },
    [api, scope]
  )
  useEffect(() => {
    const controller = new AbortController()
    void refresh(controller.signal)
    return () => {
      sequence.current++
      controller.abort()
    }
  }, [refresh])
  return {
    balance: requestState.scope === scope && !requestState.loading ? balance : null,
    error: requestState.scope === scope ? requestState.error : null,
    loading: requestState.scope !== scope || requestState.loading,
    refresh
  }
}
