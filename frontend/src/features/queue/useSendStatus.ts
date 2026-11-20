import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { apiClient } from '../../api/client'

export function useSendStatus() {
  const query = useQuery({
    queryKey: ['send-status'],
    queryFn: ({ signal }) => apiClient.sendStatus(signal),
    refetchInterval: 1500,
  })
  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState === 'visible') void query.refetch()
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [query.refetch])
  const previousPending = useRef(0)
  const [batchFinished, setBatchFinished] = useState(false)
  const pendingIndividualSends = query.data?.pending_individual_sends ?? 0

  useEffect(() => {
    if (!query.data) return
    if (pendingIndividualSends > 0) setBatchFinished(false)
    else if (previousPending.current > 0) setBatchFinished(true)
    previousPending.current = pendingIndividualSends
  }, [pendingIndividualSends, query.dataUpdatedAt])

  return {
    status: query.data?.status ?? 'idle',
    nextSendAt: query.data?.next_send_at,
    pendingIndividualSends,
    batchFinished,
    refresh: query.refetch,
  }
}
