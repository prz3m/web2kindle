import { DragDropProvider } from '@dnd-kit/react'
import { Inbox, RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '../../components/ui'
import { ArticleRow } from './ArticleRow'
import { meta, panelHeader, panelHeading, panelIcon, panelTitle, toolbar } from '../../components/ui/layout'
import type { ArticleDragData, ArticleDropData } from './DraggableArticleRow'
import { formatCount } from './formatCount'
import { groupArticles } from './groupArticles'
import { QueueActions } from './QueueActions'
import { QueueFeedback } from './QueueFeedback'
import { QueueWorkspace, SOURCE_CONTAINER_KEY } from './QueueWorkspace'
import { useQueue } from './useQueue'
import { useQueueMutations } from './useQueueMutations'
import { useSendQueue } from './useSendQueue'
import { useSendStatus } from './useSendStatus'

export { moveArticleInQueue, persistArticleMove } from './queueMove'

export function QueueView({ onSent }: { onSent: () => void }) {
  const queue = useQueue()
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
    deleteEmptyBundles,
    moveArticle,
    moveInboxToSend,
    removeArticle,
    mutationPending,
    newBundleId,
    renameBundle
  } = useQueueMutations(queue)
  const [activeDropContainer, setActiveDropContainer] = useState<string>()
  const [startingIndividuals, setStartingIndividuals] = useState(false)

  async function sendIndividuals() {
    setStartingIndividuals(true)
    try {
      await sender.send()
    } finally {
      setStartingIndividuals(false)
    }
  }

  const busy = sender.sending || status.status === 'sending' || status.pendingIndividualSends > 0
  const editingDisabled = sender.sending || mutationPending
  const sendDisabled = busy || Boolean(status.nextSendAt && new Date(status.nextSendAt) > new Date())
  const deliveryMessage = status.pendingIndividualSends > 0
    ? `Sending articles individually. ${status.pendingIndividualSends} remaining.`
    : status.batchFinished && (!sender.message || sender.lastResult?.status === 'started')
      ? 'Individual delivery finished. Check History and any delivery errors below.' : undefined
  const groups = useMemo(
    () => groupArticles(queue.data?.ungrouped_articles ?? [], true),
    [queue.data?.ungrouped_articles]
  )

  return (
    <section>
      <div className={panelHeader}>
        <div className={panelHeading}>
          <span className={panelIcon} aria-hidden><Inbox size={19} /></span>
          <div>
            <h1 className={panelTitle}>Pending queue</h1>
            <div className={meta}>
              {formatCount(queue.data?.article_count ?? 0, 'article')} pending
            </div>
          </div>
        </div>
        <div className={toolbar}>
          <Button
            onClick={() => void queue.reload()}
            aria-label="Refresh queue"
            disabled={mutationPending}
          >
            <RefreshCw size={16} aria-hidden /> Refresh
          </Button>
        </div>
      </div>

      <QueueFeedback
        loading={queue.loading}
        queueError={queue.error}
        stale={queue.stale}
        actionError={actionError}
        sendMessage={sender.messageStatus === 'error' ? sender.message : deliveryMessage ?? sender.message}
        sendMessageStatus={sender.messageStatus === 'error' ? 'error' : deliveryMessage ? 'info' : sender.messageStatus}
      />

      <QueueActions.Provider value={{
        bundles: queue.data?.draft_bundles ?? [], disabled: editingDisabled,
        move: (articleId, destination) => void moveArticle(articleId, destination === 'inbox' ? null : destination)
      }}>
      <DragDropProvider
        onDragStart={clearActionError}
        onDragOver={(event) => {
          const target = event.operation.target?.data as ArticleDropData | undefined
          setActiveDropContainer(
            target?.kind === 'source'
              ? SOURCE_CONTAINER_KEY
              : target?.containerId ?? undefined
          )
        }}
        onDragEnd={(event) => {
          setActiveDropContainer(undefined)
          if (event.canceled) return
          const source = event.operation.source?.data as ArticleDragData | undefined
          const target = event.operation.target?.data as ArticleDropData | undefined
          if (source?.kind !== 'article' || !target) return
          void moveArticle(source.articleId, target.containerId, target.beforeArticleId)
        }}
      >
        <QueueWorkspace
          groups={groups}
          bundles={queue.data?.draft_bundles ?? []}
          toSend={startingIndividuals ? [] : queue.data?.to_send_articles ?? []}
          onMoveInboxToSend={() => void moveInboxToSend()}
          onSendIndividuals={() => void sendIndividuals()}
          activeDropContainer={activeDropContainer}
          dragDisabled={editingDisabled}
          sendDisabled={sendDisabled || mutationPending}
          enqueueDisabled={editingDisabled}
          newlyCreatedBundleId={newBundleId}
          onCreateBundle={() => void createBundle()}
          onDeleteEmptyBundles={() => void deleteEmptyBundles()}
          onDeleteBundle={deleteBundle}
          onRenameBundle={renameBundle}
          onSendBundle={(bundleId) => void sender.send({ draft_bundle_id: bundleId })}
          onSendArticle={(articleId) => void sender.send({ article_id: articleId })}
          onRemoveArticle={(articleId) => void removeArticle(articleId)}
          onInitialEditComplete={completeInitialEdit}
        />
      </DragDropProvider>
      </QueueActions.Provider>
      {queue.data?.delivery_articles?.length ? (
        <section aria-label="Delivery status">
          <h2>Delivery status</h2>
          {queue.data.delivery_articles.map((article) => (
            <div key={article.identifier}>
              <p>{article.send_error ? 'Delivery failed' : article.sending_at ? 'Sending…' : 'Waiting to send'}</p>
              <ArticleRow article={article} onSend={(articleId) => void sender.send({ article_id: articleId })} sendDisabled={editingDisabled} />
            </div>
          ))}
        </section>
      ) : null}
    </section>
  )
}
