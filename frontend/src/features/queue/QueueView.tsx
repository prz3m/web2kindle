import { DragDropProvider } from '@dnd-kit/react'
import { useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { css } from 'styled-system/css'
import { ArticleRow } from './ArticleRow'
import { ArticleSelection, useArticleSelection } from './useArticleSelection'
import type { ArticleDragData, ArticleDropData } from './DraggableArticleRow'
import { compareArticles } from './groupArticles'
import { QueueActions } from './QueueActions'
import { QueueFeedback } from './QueueFeedback'
import { QueueSection } from './QueueSection'
import { QueueWorkspace } from './QueueWorkspace'
import { useQueue } from './useQueue'
import { useQueueMutations } from './useQueueMutations'
import { useSendQueue } from './useSendQueue'
import { useSendStatus } from './useSendStatus'

export { moveArticleInQueue, persistArticleMove } from './queueMove'

export function QueueView({ onSent }: { onSent: () => void }) {
  const queue = useQueue()
  const selection = useArticleSelection(queue.data)
  const dragIds = useRef<string[]>([])
  const status = useSendStatus()
  const sender = useSendQueue((result) => {
    if (result.status === 'started') {
      queue.updateData((data) => ({ ...data, to_send_articles: [] }))
    }
    void status.refresh()
    void queue.reload()
    onSent()
  })
  const {
    actionError,
    clearActionError,
    completeInitialEdit,
    createBundle,
    deleteBundle,
    deleteArticle,
    moveAllToQueue,
    moveArticles,
    mutationPending,
    newBundleId,
    renameBundle,
  } = useQueueMutations(queue)
  const [startingIndividuals, setStartingIndividuals] = useState(false)
  const [announcement, setAnnouncement] = useState('')

  async function moveWithFocus(
    articleId: string,
    destination: string | null,
    beforeArticleId?: string,
    ids = selection.movingIds(articleId),
  ) {
    const element = document.querySelector(
      `[data-article-id="${CSS.escape(articleId)}"]:not([data-dnd-placeholder])`,
    )
    const focused = element?.contains(document.activeElement)
    const selector =
      document.activeElement?.tagName === 'SELECT' ? 'select' : 'button'
    const moved = await moveArticles(ids, destination, beforeArticleId)
    // Commit the destination and enabled controls before restoring keyboard focus.
    flushSync(() => {
      if (moved) {
        selection.clear()
        setAnnouncement(
          ids.length > 1 ? `${ids.length} articles moved.` : 'Article moved.',
        )
      }
    })
    if (focused) {
      document
        .querySelector<HTMLElement>(
          `[data-article-id="${CSS.escape(articleId)}"]:not([data-dnd-placeholder]) ${selector}`,
        )
        ?.focus()
    }
  }

  async function removeWithFocus(articleId: string) {
    const section = document
      .querySelector(
        `[data-article-id="${CSS.escape(articleId)}"]:not([data-dnd-placeholder])`,
      )
      ?.closest('section')
    if (await deleteArticle(articleId)) {
      setAnnouncement('Article removed.')
      requestAnimationFrame(() => {
        const next = section?.querySelector<HTMLElement>(
          'button[aria-label^="Remove "]',
        )
        const target = next ?? section
        target?.focus()
      })
    }
  }

  async function sendIndividuals() {
    setStartingIndividuals(true)
    try {
      await sender.send()
    } finally {
      setStartingIndividuals(false)
    }
  }

  const busy =
    sender.sending ||
    status.status === 'sending' ||
    status.pendingIndividualSends > 0
  const editingDisabled = sender.sending || mutationPending
  const sendDisabled =
    busy ||
    Boolean(status.nextSendAt && new Date(status.nextSendAt) > new Date())
  const deliveryMessage =
    status.pendingIndividualSends > 0
      ? `Sending articles (${status.pendingIndividualSends} remaining)`
      : status.batchFinished &&
          (!sender.message || sender.lastResult?.status === 'started')
        ? 'Individual delivery finished. Check History and any delivery errors below.'
        : undefined
  const inboxArticles = useMemo(
    () =>
      [...(queue.data?.ungrouped_articles ?? [])].sort((left, right) =>
        compareArticles(right, left),
      ),
    [queue.data?.ungrouped_articles],
  )
  const failedArticles =
    queue.data?.delivery_articles?.filter((article) => article.send_error) ?? []

  return (
    <div>
      <h1 className={srOnly}>Queue</h1>
      <span className={srOnly} aria-live="polite">
        {selection.ids.length
          ? `${selection.ids.length} ${selection.ids.length === 1 ? 'article' : 'articles'} selected.`
          : announcement}
      </span>

      <QueueFeedback
        loading={queue.loading}
        queueError={queue.error}
        stale={queue.stale}
        actionError={actionError}
        sendMessage={
          sender.messageStatus === 'error'
            ? sender.message
            : (deliveryMessage ?? sender.message)
        }
        sendMessageStatus={
          sender.messageStatus === 'error'
            ? 'error'
            : deliveryMessage
              ? 'info'
              : sender.messageStatus
        }
        onRetry={() => void queue.reload()}
        retryDisabled={mutationPending}
      />

      <ArticleSelection.Provider value={selection}>
        <QueueActions.Provider
          value={{
            bundles: queue.data?.draft_bundles ?? [],
            disabled: editingDisabled,
            remove: (articleId) => void removeWithFocus(articleId),
            move: (articleId, destination) =>
              void moveWithFocus(
                articleId,
                destination === 'inbox' ? null : destination,
              ),
          }}
        >
          <DragDropProvider
            onDragStart={(event) => {
              clearActionError()
              const source = event.operation.source?.data as
                ArticleDragData | undefined
              if (!source) return
              dragIds.current = source.articleIds ?? [source.articleId]
              if (!selection.ids.includes(source.articleId)) selection.clear()
            }}
            onDragEnd={(event) => {
              if (event.canceled) return
              const source = event.operation.source?.data as
                ArticleDragData | undefined
              const target = event.operation.target?.data as
                ArticleDropData | undefined
              if (source?.kind !== 'article' || !target) return
              void moveWithFocus(
                source.articleId,
                target.containerId,
                target.beforeArticleId,
                dragIds.current,
              )
            }}
          >
            <QueueWorkspace
              onMoveAll={() => void moveAllToQueue()}
              inboxArticles={inboxArticles}
              bundles={queue.data?.draft_bundles ?? []}
              toSend={
                startingIndividuals ? [] : (queue.data?.to_send_articles ?? [])
              }
              onSendIndividuals={() => void sendIndividuals()}
              dragDisabled={editingDisabled}
              sendDisabled={sendDisabled || mutationPending}
              enqueueDisabled={editingDisabled}
              newlyCreatedBundleId={newBundleId}
              onCreateBundle={() => void createBundle()}
              onDeleteBundle={deleteBundle}
              onRenameBundle={renameBundle}
              onSendBundle={(bundleId) =>
                void sender.send({ draft_bundle_id: bundleId })
              }
              onSendArticle={(articleId) =>
                void sender.send({ article_id: articleId })
              }
              onInitialEditComplete={completeInitialEdit}
            />
          </DragDropProvider>
          {failedArticles.length ? (
            <QueueSection title="Delivery errors" tone="subtle" last>
              {failedArticles.map((article) => (
                <div
                  key={article.identifier}
                  data-article-id={article.identifier}
                >
                  <ArticleRow
                    article={article}
                    allowMove={false}
                    onSend={(articleId) =>
                      void sender.send({ article_id: articleId })
                    }
                    sendDisabled={editingDisabled}
                  />
                </div>
              ))}
            </QueueSection>
          ) : null}
        </QueueActions.Provider>
      </ArticleSelection.Provider>
    </div>
  )
}

const srOnly = css({ srOnly: true })
