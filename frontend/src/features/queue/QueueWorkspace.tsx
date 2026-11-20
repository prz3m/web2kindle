import { useDroppable } from '@dnd-kit/react'
import { css } from 'styled-system/css'
import type { ArticleSummary, DraftBundleSummary } from '../../api/types'
import { DesignButton } from '../../components/penpot'
import { TO_SEND_CONTAINER_KEY } from './queueMove'
import { ArticleGrid } from './ArticleGrid'
import { BundleCard } from './BundleCard'
import type { ArticleDropData } from './DraggableArticleRow'
import { EmptySection, QueueSection } from './QueueSection'

export const SOURCE_CONTAINER_KEY = 'source-inbox'

type QueueWorkspaceProps = {
  onMoveAll: () => void
  inboxArticles: ArticleSummary[]
  bundles: DraftBundleSummary[]
  toSend: ArticleSummary[]
  onSendIndividuals: () => void
  dragDisabled: boolean
  sendDisabled: boolean
  enqueueDisabled: boolean
  newlyCreatedBundleId?: string
  onCreateBundle: () => void
  onDeleteBundle: (bundleId: string) => Promise<boolean>
  onRenameBundle: (bundleId: string, title: string) => Promise<boolean>
  onSendBundle: (bundleId: string) => void
  onSendArticle: (articleId: string) => void
  onInitialEditComplete: () => void
}

export function QueueWorkspace({
  onMoveAll,
  inboxArticles,
  bundles,
  toSend,
  onSendIndividuals,
  dragDisabled,
  sendDisabled,
  enqueueDisabled,
  newlyCreatedBundleId,
  onCreateBundle,
  onDeleteBundle,
  onRenameBundle,
  onSendBundle,
  onSendArticle,
  onInitialEditComplete,
}: QueueWorkspaceProps) {
  const sourceDrop = useDroppable<ArticleDropData>({
    id: SOURCE_CONTAINER_KEY,
    data: { kind: 'source', containerId: null },
    disabled: dragDisabled,
  })
  const toSendDrop = useDroppable<ArticleDropData>({
    id: TO_SEND_CONTAINER_KEY,
    data: { kind: 'position', containerId: TO_SEND_CONTAINER_KEY },
    disabled: dragDisabled,
  })

  async function deleteBundle(bundleId: string) {
    const deleted = await onDeleteBundle(bundleId)
    if (deleted)
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLButtonElement>('[data-create-bundle]')
          ?.focus(),
      )
    return deleted
  }

  return (
    <div>
      <QueueSection
        title="Recent articles"
        dropRef={sourceDrop.ref}
        source
        action={
          inboxArticles.length ? (
            <DesignButton disabled={enqueueDisabled} onClick={onMoveAll}>
              Move all to queue
            </DesignButton>
          ) : undefined
        }
      >
        <ArticleGrid
          articles={inboxArticles}
          containerId={null}
          disabled={dragDisabled}
          onSendArticle={onSendArticle}
          emptyMessage="No recent articles yet."
        />
      </QueueSection>

      <QueueSection
        title="Queue"
        tone="subtle"
        dropRef={toSendDrop.ref}
        action={
          toSend.length ? (
            <DesignButton
              variant="primary"
              onClick={onSendIndividuals}
              disabled={
                sendDisabled || !toSend.some((article) => !article.send_error)
              }
            >
              Send all
            </DesignButton>
          ) : undefined
        }
      >
        <ArticleGrid
          articles={toSend}
          containerId={TO_SEND_CONTAINER_KEY}
          disabled={dragDisabled}
          onSendArticle={onSendArticle}
          emptyMessage="No articles queued."
        />
      </QueueSection>

      <QueueSection
        title="Bundles"
        last
        action={
          <DesignButton
            disabled={dragDisabled}
            onClick={onCreateBundle}
            data-create-bundle
          >
            Create bundle
          </DesignButton>
        }
      >
        {bundles.length ? (
          <div className={bundleList}>
            {bundles.map((bundle) => (
              <BundleCard
                key={bundle.bundle_id}
                bundle={bundle}
                dragDisabled={dragDisabled}
                newlyCreated={newlyCreatedBundleId === bundle.bundle_id}
                sendDisabled={sendDisabled}
                onSendBundle={onSendBundle}
                onSendArticle={onSendArticle}
                onRename={onRenameBundle}
                onDelete={deleteBundle}
                onInitialEditComplete={onInitialEditComplete}
              />
            ))}
          </div>
        ) : (
          <EmptySection>No bundles created yet.</EmptySection>
        )}
      </QueueSection>
    </div>
  )
}

const bundleList = css({ display: 'grid', gap: 'w2k.16', minWidth: '0' })
