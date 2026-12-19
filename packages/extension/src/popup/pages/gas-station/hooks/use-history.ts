import { useCallback, useEffect, useRef, useState } from 'react'
import {
  gasStationApi,
  type GasStationApi,
  type HistoryItem,
  type HistoryPage
} from '../api/endpoints'

type History = Awaited<ReturnType<GasStationApi['history']>>

const PAGE_SIZE = 20

function mergeHistory(previous: HistoryPage, next: HistoryPage): HistoryPage {
  const seen = new Set(previous.list.map(item => String(item.id)))
  const appended: HistoryItem[] = next.list.filter(item => !seen.has(String(item.id)))
  return { ...next, list: [...previous.list, ...appended] }
}

export function useHistory(scope: string) {
  const [state, setState] = useState<{ scope: string; result: History | null; error: unknown }>({
    scope,
    result: null,
    error: null
  })
  const [filter, setFilter] = useState<'deposit' | 'gas_request' | 'withdraw' | undefined>()
  const [loading, setLoading] = useState(false)
  const pageRef = useRef(1)
  const loadingRef = useRef(false)
  const sequence = useRef(0)
  const abortRef = useRef<AbortController | null>(null)
  const resultRef = useRef<History | null>(null)
  const result = state.scope === scope ? state.result : null
  resultRef.current = result

  const loadPage = useCallback(
    async (pageNumber: number, signal?: AbortSignal) => {
      if (!gasStationApi) return
      const requestId = ++sequence.current
      loadingRef.current = true
      setLoading(true)
      try {
        const next = await gasStationApi.history(
          { type: filter, page_number: pageNumber, page_size: PAGE_SIZE },
          signal
        )
        if (signal?.aborted || requestId !== sequence.current) return
        const previous = pageNumber > 1 ? resultRef.current : null
        const merged = previous ? mergeHistory(previous, next) : next
        pageRef.current = next.page_number
        resultRef.current = merged
        setState({ scope, result: merged, error: null })
      } catch (error) {
        if (signal?.aborted || requestId !== sequence.current) return
        setState(current => ({
          scope,
          result: pageNumber > 1 && current.scope === scope ? current.result : null,
          error
        }))
      } finally {
        if (requestId === sequence.current) {
          loadingRef.current = false
          setLoading(false)
        }
      }
    },
    [filter, scope]
  )

  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      pageRef.current = 1
      await loadPage(1, signal)
    },
    [loadPage]
  )

  const loadMore = useCallback(async () => {
    if (loadingRef.current || !resultRef.current?.has_next_page) return
    await loadPage(pageRef.current + 1, abortRef.current?.signal)
  }, [loadPage])

  useEffect(() => {
    const controller = new AbortController()
    abortRef.current = controller
    pageRef.current = 1
    void refresh(controller.signal)
    return () => {
      sequence.current++
      controller.abort()
      if (abortRef.current === controller) abortRef.current = null
    }
  }, [refresh])

  return {
    result,
    error: state.scope === scope ? state.error : null,
    loading,
    loadingMore: loading && result !== null,
    loadMore,
    filter,
    setFilter,
    refresh
  }
}
