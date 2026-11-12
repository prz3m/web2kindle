import { useCallback, useState } from 'react'
import { apiClient } from '../../api/client'
import type { DraftBundleSummary, QueueResponse } from '../../api/types'
import { ApiError } from '../../api/types'
import { compareArticles } from './groupArticles'
import { persistArticleMove } from './queueMove'

type QueueController = {
  data?: QueueResponse
  reload: () => Promise<void>
  updateData: (update: (current: QueueResponse) => QueueResponse) => void
}

export function useQueueMutations(queue: QueueController) {
  const [actionError, setActionError] = useState<string>()
  const [mutationPending, setMutationPending] = useState(false)
  const [newBundleId, setNewBundleId] = useState<string>()

  const displayActionError = useCallback((error: unknown) => {
    setActionError(
      error instanceof ApiError && error.problem
        ? error.problem.detail
        : error instanceof Error
          ? error.message
          : 'Action failed.'
    )
  }, [])

  const runMutation = useCallback(
    async <T,>(
      action: () => Promise<T>,
      onSuccess: (result: T) => void,
      onSettled?: () => Promise<void>
    ): Promise<boolean> => {
      if (mutationPending) return false
      setMutationPending(true)
      setActionError(undefined)
      try {
        const result = await action()
        onSuccess(result)
        return true
      } catch (error) {
        displayActionError(error)
        return false
      } finally {
        try {
          await onSettled?.()
        } finally {
          setMutationPending(false)
        }
      }
    },
    [displayActionError, mutationPending]
  )

  const createBundle = useCallback(
    () =>
      runMutation(
        () => apiClient.createDraftBundle({ article_ids: [] }),
        (created: DraftBundleSummary) => {
          queue.updateData((current) => ({
            ...current,
            draft_bundles: [
              created,
              ...current.draft_bundles.filter((bundle) => bundle.bundle_id !== created.bundle_id)
            ]
          }))
          setNewBundleId(created.bundle_id)
        }
      ),
    [queue, runMutation]
  )

  const renameBundle = useCallback(
    (bundleId: string, title: string) =>
      runMutation(
        () => apiClient.renameDraftBundle(bundleId, title),
        (updated: DraftBundleSummary) => {
          queue.updateData((current) => ({
            ...current,
            draft_bundles: current.draft_bundles.map((bundle) =>
              bundle.bundle_id === bundleId ? updated : bundle
            )
          }))
        }
      ),
    [queue, runMutation]
  )

  const deleteBundle = useCallback(
    (bundleId: string) => {
      const deleted = queue.data?.draft_bundles.find((bundle) => bundle.bundle_id === bundleId)
      return runMutation(
        () => apiClient.deleteDraftBundle(bundleId),
        () => {
          queue.updateData((current) => ({
            ...current,
            draft_bundles: current.draft_bundles.filter((bundle) => bundle.bundle_id !== bundleId),
            ungrouped_articles: [
              ...current.ungrouped_articles,
              ...(deleted?.articles ?? [])
            ].sort(compareArticles)
          }))
          setNewBundleId((current) => (current === bundleId ? undefined : current))
        }
      )
    },
    [queue, runMutation]
  )

  const deleteEmptyBundles = useCallback(
    () =>
      runMutation(
        () => apiClient.deleteEmptyDraftBundles(),
        (result) => {
          if (!result.deleted_bundle_ids.length) return
          const deletedIds = new Set(result.deleted_bundle_ids)
          queue.updateData((current) => ({
            ...current,
            draft_bundles: current.draft_bundles.filter((bundle) => !deletedIds.has(bundle.bundle_id))
          }))
          setNewBundleId((current) =>
            current && deletedIds.has(current) ? undefined : current
          )
        },
        queue.reload
      ),
    [queue, runMutation]
  )

  const moveArticle = useCallback(
    async (
      articleId: string,
      destinationBundleId: string | null,
      beforeArticleId?: string
    ): Promise<boolean> => {
      if (mutationPending || !queue.data) return false
      setMutationPending(true)
      setActionError(undefined)
      try {
        return await persistArticleMove(
          queue.data,
          articleId,
          destinationBundleId,
          beforeArticleId,
          (data) => queue.updateData(() => data),
          (request) => apiClient.moveArticles(request),
          queue.reload
        )
      } catch (error) {
        displayActionError(error)
        return false
      } finally {
        setMutationPending(false)
      }
    },
    [displayActionError, mutationPending, queue]
  )

  const moveInboxToSend = useCallback(
    () => {
      const articleIds = queue.data?.ungrouped_articles.map((article) => article.identifier) ?? []
      if (!articleIds.length) return Promise.resolve(false)
      return runMutation(
        () => apiClient.moveArticles({ article_ids: articleIds, destination: 'to_send' }),
        () => {
          queue.updateData((current) => ({
            ...current,
            ungrouped_articles: [],
            to_send_articles: [
              ...current.to_send_articles,
              ...current.ungrouped_articles
            ]
          }))
        },
        queue.reload
      )
    },
    [queue, runMutation]
  )

  const removeArticle = useCallback(
    (articleId: string) =>
      runMutation(
        () => apiClient.deleteArticle(articleId),
        () => queue.updateData((current) => ({
          ...current,
          article_count: current.article_count - 1,
          ungrouped_articles: current.ungrouped_articles.filter((article) => article.identifier !== articleId),
          to_send_articles: current.to_send_articles.filter((article) => article.identifier !== articleId),
          delivery_articles: current.delivery_articles.filter((article) => article.identifier !== articleId),
          draft_bundles: current.draft_bundles.map((bundle) => ({
            ...bundle,
            articles: bundle.articles.filter((article) => article.identifier !== articleId),
            article_count: bundle.articles.filter((article) => article.identifier !== articleId).length
          }))
        })),
        queue.reload
      ),
    [queue, runMutation]
  )

  const clearActionError = useCallback(() => setActionError(undefined), [])
  const completeInitialEdit = useCallback(() => setNewBundleId(undefined), [])

  return {
    actionError,
    clearActionError,
    completeInitialEdit,
    createBundle,
    deleteBundle,
    deleteEmptyBundles,
    moveArticle,
    moveInboxToSend,
    removeArticle,
    mutationPending,
    newBundleId,
    renameBundle
  }
}
