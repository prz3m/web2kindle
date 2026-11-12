import { KeyboardSensor, PointerSensor, useDraggable, useDroppable } from '@dnd-kit/react'
import { css } from 'styled-system/css'
import type { ArticleSummary } from '../../api/types'
import { ArticleRow } from './ArticleRow'
import { TO_SEND_CONTAINER_KEY } from './queueMove'

export type ArticleDragData = {
  kind: 'article'
  articleId: string
  containerId: string | null
}

export type ArticleDropData = {
  kind: 'position' | 'source'
  containerId: string | null
  beforeArticleId?: string
}

type Props = {
  article: ArticleSummary
  containerId: string | null
  disabled: boolean
  sendDisabled: boolean
  onSendArticle: (articleId: string) => void
  onRemoveArticle: (articleId: string) => void
}

const inboxSensors = [
  PointerSensor.configure({ activatorElements: (source) => [source.element] }),
  KeyboardSensor
]

export function DraggableArticleRow({
  article,
  containerId,
  disabled,
  sendDisabled,
  onSendArticle,
  onRemoveArticle
}: Props) {
  const draggable = useDraggable<ArticleDragData>({
    id: `article:${article.identifier}`,
    data: { kind: 'article', articleId: article.identifier, containerId },
    sensors: containerId === null ? inboxSensors : undefined,
    disabled
  })
  const droppable = useDroppable<ArticleDropData>({
    id: `before:${containerId ?? 'source'}:${article.identifier}`,
    data: {
      kind: 'position',
      containerId,
      beforeArticleId: article.identifier
    },
    disabled: containerId === null || containerId === TO_SEND_CONTAINER_KEY || disabled
  })

  return (
    <li
      ref={(element) => {
        draggable.ref(element)
        droppable.ref(element)
      }}
      className={rowContainer}
      data-article-id={article.identifier}
      data-container-id={containerId ?? 'source'}
      data-whole-row-drag={containerId === null && !disabled || undefined}
      data-dragging={draggable.isDragging || undefined}
      data-drop-target={droppable.isDropTarget || undefined}
    >
      {droppable.isDropTarget ? <span className={dropIndicator} aria-hidden /> : null}
      <ArticleRow
        article={article}
        showActions
        sourceLabel={containerId ? article.source_host ?? 'Unknown source' : undefined}
        dragHandleRef={(element) => draggable.handleRef(element)}
        sendDisabled={sendDisabled}
        onSend={onSendArticle}
        onRemove={onRemoveArticle}
      />
    </li>
  )
}

export function BundleEndDropZone({
  bundleId,
  disabled,
  empty
}: {
  bundleId: string
  disabled: boolean
  empty: boolean
}) {
  const droppable = useDroppable<ArticleDropData>({
    id: `end:${bundleId}`,
    data: { kind: 'position', containerId: bundleId },
    disabled
  })

  return (
    <li
      ref={droppable.ref}
      className={endDropZone}
      data-bundle-end={bundleId}
      data-empty={empty || undefined}
      data-drop-target={droppable.isDropTarget || undefined}
    >
      {empty ? 'Drag an article here' : droppable.isDropTarget ? 'Place at end' : null}
    </li>
  )
}

const rowContainer = css({
  listStyle: 'none',
  minWidth: '0',
  position: 'relative',
  '&[data-whole-row-drag]': {
    cursor: 'grab',
    '&:active': { cursor: 'grabbing' }
  },
  '&[data-dragging]': {
    bg: 'white',
    opacity: '1',
    zIndex: '2'
  }
})

const dropIndicator = css({
  bg: 'blue.9',
  borderRadius: 'full',
  height: '2px',
  left: '2',
  pointerEvents: 'none',
  position: 'absolute',
  right: '2',
  top: '-1px',
  zIndex: '1'
})

const endDropZone = css({
  alignItems: 'center',
  borderColor: 'transparent',
  borderRadius: 'l2',
  borderWidth: '1px',
  color: 'gray.10',
  display: 'flex',
  flex: '1',
  justifyContent: 'center',
  minHeight: '8',
  mx: '2',
  my: '2',
  textStyle: 'sm',
  transitionDuration: 'fast',
  transitionProperty: 'background-color, border-color, color',
  '&[data-empty]': {
    borderColor: 'gray.5',
    borderStyle: 'dashed',
    minHeight: '24'
  },
  '&[data-drop-target]': {
    bg: 'blue.a3',
    borderColor: 'blue.8',
    color: 'blue.11'
  }
})
