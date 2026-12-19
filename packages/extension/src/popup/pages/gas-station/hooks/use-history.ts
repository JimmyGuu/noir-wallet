import { useCallback, useEffect, useState } from 'react'
import { gasStationApi, type GasStationApi } from '../api/endpoints'

type History = Awaited<ReturnType<GasStationApi['history']>>

export function useHistory(scope: string) {
  const [state, setState] = useState<{ scope: string; result: History | null; error: unknown }>({
    scope,
    result: null,
    error: null
  })
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState<'deposit' | 'gas_request' | 'withdraw' | undefined>()
  const [loading, setLoading] = useState(false)
  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      if (!gasStationApi) return
      setLoading(true)
      try {
        const result = await gasStationApi.history(
          { type: filter, page_number: page, page_size: 20 },
          signal
        )
        if (!signal?.aborted) setState({ scope, result, error: null })
      } catch (error) {
        if (!signal?.aborted) setState({ scope, result: null, error })
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [filter, page, scope]
  )
  useEffect(() => {
    const controller = new AbortController()
    void refresh(controller.signal)
    return () => controller.abort()
  }, [refresh])
  return {
    result: state.scope === scope ? state.result : null,
    error: state.scope === scope ? state.error : null,
    loading,
    page,
    setPage,
    filter,
    setFilter,
    refresh
  }
}
