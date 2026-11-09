import { useCallback, useEffect, useRef, useState } from 'react'
import { apiClient } from '../../api/client'
import type { QueueResponse } from '../../api/types'

type State = {
  data?: QueueResponse
  loading: boolean
  error?: string
  stale: boolean
}

export function useQueue() {
  const [state, setState] = useState<State>({ loading: true, stale: false })
  const abortRef = useRef<AbortController | null>(null)

  const load = useCallback(async () => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setState((current) => ({ ...current, loading: !current.data, error: undefined }))
    try {
      const data = await apiClient.queue(controller.signal)
      if (controller.signal.aborted) return
      setState({ data, loading: false, stale: false })
    } catch (error) {
      if (controller.signal.aborted || error instanceof DOMException && error.name === 'AbortError') return
      setState((current) => ({
        ...current,
        loading: false,
        stale: Boolean(current.data),
        error: error instanceof Error ? error.message : 'Queue could not be loaded'
      }))
    }
  }, [])

  useEffect(() => {
    void load()
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, 3000)
    return () => {
      window.clearInterval(interval)
      abortRef.current?.abort()
    }
  }, [load])

  const updateData = useCallback((update: (current: QueueResponse) => QueueResponse) => {
    abortRef.current?.abort()
    setState((current) => current.data ? { ...current, data: update(current.data) } : current)
  }, [])

  return { ...state, reload: load, updateData }
}
