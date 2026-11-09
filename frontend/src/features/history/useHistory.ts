import { useCallback, useEffect, useRef, useState } from 'react'
import { apiClient } from '../../api/client'
import type { HistoryResponse } from '../../api/types'

type State = {
  data?: HistoryResponse
  loading: boolean
  error?: string
}

export function useHistory() {
  const [state, setState] = useState<State>({ loading: true })
  const abortRef = useRef<AbortController | null>(null)

  const load = useCallback(async () => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setState((current) => ({ ...current, loading: !current.data, error: undefined }))
    try {
      setState({ data: await apiClient.history(controller.signal), loading: false })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setState({
        data: undefined,
        loading: false,
        error: error instanceof Error ? error.message : 'History could not be loaded'
      })
    }
  }, [])

  useEffect(() => {
    void load()
    return () => abortRef.current?.abort()
  }, [load])

  return { ...state, reload: load }
}
