import { useDroppable } from '@dnd-kit/react'
import { Plus, Trash2 } from 'lucide-react'
import { css, cx } from 'styled-system/css'
import type { ArticleSummary, DraftBundleSummary } from '../../api/types'
import { Button } from '../../components/ui'
import { BundleCard } from './BundleCard'
import { DraggableArticleRow } from './DraggableArticleRow'
import type { ArticleDropData } from './DraggableArticleRow'
import type { ArticleGroup } from './groupArticles'
import { SourceGroup } from './SourceGroup'
import { TO_SEND_CONTAINER_KEY } from './queueMove'

export const SOURCE_CONTAINER_KEY = 'source-inbox'

type WorkspaceProps = {
  groups: ArticleGroup[]
  bundles: DraftBundleSummary[]
  toSend: ArticleSummary[]
  onSendIndividuals: () => void
  onMoveInboxToSend: () => void
  activeDropContainer?: string
  dragDisabled: boolean
  sendDisabled: boolean
  enqueueDisabled: boolean
  newlyCreatedBundleId?: string
  onCreateBundle: () => void
  onDeleteEmptyBundles: () => void
  onDeleteBundle: (bundleId: string) => Promise<boolean>
  onRenameBundle: (bundleId: string, title: string) => Promise<boolean>
  onSendBundle: (bundleId: string) => void
  onSendArticle: (articleId: string) => void
  onRemoveArticle: (articleId: string) => void
  onInitialEditComplete: () => void
}

export function QueueWorkspace({
  groups,
  bundles,
  toSend,
  onSendIndividuals,
  onMoveInboxToSend,
  activeDropContainer,
  dragDisabled,
  sendDisabled,
  enqueueDisabled,
  newlyCreatedBundleId,
  onCreateBundle,
  onDeleteEmptyBundles,
  onDeleteBundle,
  onRenameBundle,
  onSendBundle,
  onSendArticle,
  onRemoveArticle,
  onInitialEditComplete
}: WorkspaceProps) {
  const sourceDrop = useDroppable<ArticleDropData>({
    id: SOURCE_CONTAINER_KEY,
    data: { kind: 'source', containerId: null },
    disabled: dragDisabled
  })

  const toSendDrop = useDroppable<ArticleDropData>({
    id: TO_SEND_CONTAINER_KEY,
    data: { kind: 'position', containerId: TO_SEND_CONTAINER_KEY },
    disabled: dragDisabled
  })

  return (
    <div className={workbench}>
      <aside
        ref={sourceDrop.ref}
        className={sourcePane}
        data-source-drop
        data-drop-target={
          (sourceDrop.isDropTarget || activeDropContainer === SOURCE_CONTAINER_KEY) || undefined
        }
        aria-label="Inbox"
      >
        <div className={workspaceHeader}>
          <div>
            <h2 className={workspaceTitle}>Inbox</h2>
          </div>
          <Button
            onClick={onMoveInboxToSend}
            disabled={dragDisabled || !groups.length}
          >
            Move all to To send
          </Button>
        </div>
        <div className={sourceGroups}>
          {groups.length ? groups.map((group) => (
            <SourceGroup
              key={group.label}
              group={group}
              draggable
              dragDisabled={dragDisabled}
              sendDisabled={enqueueDisabled}
              onSendArticle={onSendArticle}
              onRemoveArticle={onRemoveArticle}
            />
          )) : <p className={emptyMessage}>Your inbox is empty.</p>}
        </div>
      </aside>

      <aside ref={toSendDrop.ref} className={cx(sourcePane, toSendPane)} aria-label="To send"
        data-drop-target={(toSendDrop.isDropTarget || activeDropContainer === TO_SEND_CONTAINER_KEY) || undefined}>
        <div className={workspaceHeader}>
          <div>
            <h2 className={workspaceTitle}>To send</h2>
          </div>
        </div>
        <div className={sourceGroups}>
          <Button className={css({ justifySelf: 'start' })} variant="primary" onClick={onSendIndividuals}
            disabled={enqueueDisabled || !toSend.some((article) => !article.send_error)}>
            Send articles
          </Button>
          {toSend.length ? (
            <ol className={css({ listStyle: 'none', m: '0', p: '0', bg: 'white' })}>
              {toSend.map((article) => (
                <DraggableArticleRow key={article.identifier} article={article}
                  containerId={TO_SEND_CONTAINER_KEY} disabled={dragDisabled}
                  sendDisabled={dragDisabled} onSendArticle={onSendArticle} />
              ))}
            </ol>
          ) : <p className={emptyMessage}>Move articles here to send them individually.</p>}
        </div>
      </aside>

      <section className={bundleWorkspace} aria-labelledby="bundles-heading">
        <div className={workspaceHeader}>
          <div>
            <h2 id="bundles-heading" className={workspaceTitle}>Bundles</h2>
          </div>
          <div className={bundleActions}>
            {bundles.some((bundle) => bundle.article_count === 0) ? (
              <Button disabled={dragDisabled} onClick={onDeleteEmptyBundles}>
                <Trash2 size={16} aria-hidden /> Delete empty bundles
              </Button>
            ) : null}
            <Button variant="primary" disabled={dragDisabled} onClick={onCreateBundle}>
              <Plus size={16} aria-hidden /> New bundle
            </Button>
          </div>
        </div>
        <div className={bundleGrid}>
          {bundles.map((bundle) => (
            <BundleCard
              key={bundle.bundle_id}
              bundle={bundle}
              dragDisabled={dragDisabled}
              dropTarget={activeDropContainer === bundle.bundle_id}
              newlyCreated={newlyCreatedBundleId === bundle.bundle_id}
              sendDisabled={sendDisabled}
              onSendBundle={onSendBundle}
              onSendArticle={onSendArticle}
              onRemoveArticle={onRemoveArticle}
              onRename={onRenameBundle}
              onDelete={onDeleteBundle}
              onInitialEditComplete={onInitialEditComplete}
            />
          ))}
          {!bundles.length ? (
            <div className={emptyBundles}>
              <p className={emptyBundleTitle}>Create your first bundle</p>
              <p className={emptyMessage}>Bundles are optional. Group articles when you want one combined EPUB.</p>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  )
}

const workbench = css({
  alignItems: 'start',
  display: 'grid',
  gap: '4',
  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
  '@media (max-width: 1100px)': {
    gridTemplateColumns: 'minmax(0, 1fr)'
  }
})

const sourcePane = css({
  bg: 'gray.2',
  borderColor: 'gray.5',
  borderRadius: 'l3',
  borderWidth: '1px',
  display: 'grid',
  gridTemplateRows: 'auto minmax(0, 1fr)',
  maxHeight: 'calc(100vh - 32px)',
  minWidth: '0',
  overflow: 'hidden',
  transitionDuration: 'fast',
  transitionProperty: 'border-color',
  '&[data-drop-target]': {
    borderColor: 'blue.8',
  },
  '@media (max-width: 1100px)': {
    maxHeight: 'none'
  }
})

const toSendPane = css({
  gridColumn: 'span 2',
  '@media (max-width: 1100px)': {
    gridColumn: 'auto'
  }
})

const bundleWorkspace = css({
  gridColumn: '1 / -1',
  minWidth: '0'
})

const workspaceHeader = css({
  alignItems: 'center',
  display: 'flex',
  gap: '3',
  justifyContent: 'space-between',
  minHeight: '15',
  px: '3.5',
  py: '3',
  '@media (max-width: 760px)': {
    alignItems: 'stretch',
    flexDirection: 'column'
  }
})

const bundleActions = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '2'
})

const workspaceTitle = css({
  color: 'gray.12',
  fontSize: 'md',
  fontWeight: 'bold',
  letterSpacing: '-0.02em',
  lineHeight: '1.2',
  margin: '0'
})


const sourceGroups = css({
  display: 'grid',
  gap: '3',
  minHeight: '0',
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  p: '3',
  pt: '0'
})

const bundleGrid = css({
  display: 'grid',
  gap: '3',
  gridTemplateColumns: 'minmax(0, 1fr)',
  '@media (max-width: 1100px)': {
    gridTemplateColumns: 'minmax(0, 1fr)'
  }
})

const emptyBundles = css({
  alignItems: 'center',
  bg: 'white',
  borderColor: 'gray.5',
  borderRadius: 'l3',
  borderStyle: 'dashed',
  borderWidth: '1px',
  display: 'flex',
  flexDirection: 'column',
  gridColumn: '1 / -1',
  justifyContent: 'center',
  minHeight: '16rem',
  p: '6',
  textAlign: 'center'
})

const emptyBundleTitle = css({
  color: 'gray.12',
  fontWeight: 'semibold',
  margin: '0'
})

const emptyMessage = css({
  color: 'gray.10',
  margin: '1 0 0',
  textStyle: 'sm'
})
