import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { apiClient } from '../../api/client'
import type { QueueResponse } from '../../api/types'

const queueKey = ['queue'] as const

export function useQueue() {
  const client = useQueryClient()
  const query = useQuery({
    queryKey: queueKey,
    queryFn: ({ signal }) => apiClient.queue(signal),
    refetchInterval: 3000,
    refetchOnWindowFocus: false,
  })

  const reload = useCallback(async () => {
    await query.refetch()
  }, [query.refetch])

  const updateData = useCallback(
    (update: (current: QueueResponse) => QueueResponse) => {
      void client.cancelQueries({ queryKey: queueKey })
      client.setQueryData<QueueResponse>(queueKey, (current) =>
        current ? update(current) : current,
      )
    },
    [client],
  )

  return {
    data: query.data,
    loading: query.isLoading,
    error: query.error
      ? query.error instanceof Error
        ? query.error.message
        : 'Queue could not be loaded'
      : undefined,
    stale: query.isError && Boolean(query.data),
    reload,
    updateData,
  }
}
