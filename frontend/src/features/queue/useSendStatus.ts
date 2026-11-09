import { useCallback, useEffect, useRef, useState } from 'react'
import { apiClient } from '../../api/client'

export function useSendStatus() {
  const [pendingIndividualSends, setPendingIndividualSends] = useState(0)
  const [nextSendAt, setNextSendAt] = useState<string | null>()
  const [status, setStatus] = useState<'idle' | 'sending'>('idle')
  const previousPending = useRef(0)
  const [batchFinished, setBatchFinished] = useState(false)

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const result = await apiClient.sendStatus(signal)
    setStatus(result.status)
    setNextSendAt(result.next_send_at)
    const pending = result.pending_individual_sends ?? 0
    if (pending > 0) setBatchFinished(false)
    else if (previousPending.current > 0) setBatchFinished(true)
    previousPending.current = pending
    setPendingIndividualSends(pending)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const tick = () => {
      if (document.visibilityState === 'visible') void refresh(controller.signal).catch(() => {})
    }
    tick()
    const interval = window.setInterval(tick, 1500)
    window.addEventListener('focus', tick)
    document.addEventListener('visibilitychange', tick)
    return () => {
      controller.abort()
      window.clearInterval(interval)
      window.removeEventListener('focus', tick)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [refresh])

  return { status, nextSendAt, pendingIndividualSends, batchFinished, refresh }
}
