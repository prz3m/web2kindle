import {
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
} from '@dnd-kit/react'
import { PointerActivationConstraints } from '@dnd-kit/dom'
import { css } from 'styled-system/css'
import { useContext } from 'react'
import type { ArticleSummary } from '../../api/types'
import { ArticleRow } from './ArticleRow'
import { TO_SEND_CONTAINER_KEY } from './queueMove'
import { compareArticles } from './groupArticles'
import { ArticleSelection } from './useArticleSelection'

export type ArticleDragData = {
  kind: 'article'
  articleId: string
  containerId: string | null
  article: ArticleSummary
  articleIds?: string[]
  previewArticle?: ArticleSummary
}

export type ArticleDropData = {
  kind: 'position' | 'source'
  containerId: string | null
  beforeArticleId?: string
}

type DraggableArticleRowProps = {
  article: ArticleSummary
  containerId: string | null
  disabled: boolean
  sendDisabled: boolean
  onSendArticle: (articleId: string) => void
}

function articleSensors(wholeRow: boolean) {
  return [
    PointerSensor.configure({
      activatorElements: (source) => [
        wholeRow ? source.element : (source.handle ?? source.element),
      ],
      preventActivation: (event, source) =>
        event.ctrlKey ||
        event.metaKey ||
        Boolean(PointerSensor.defaults.preventActivation?.(event, source)),
      activationConstraints: (event) =>
        event.pointerType === 'touch'
          ? [
              new PointerActivationConstraints.Delay({
                value: 250,
                tolerance: 5,
              }),
            ]
          : [new PointerActivationConstraints.Distance({ value: 5 })],
    }),
    KeyboardSensor.configure({
      preventActivation: (event, source) =>
        event.ctrlKey ||
        event.metaKey ||
        KeyboardSensor.defaults.preventActivation(event, source),
    }),
  ]
}
const inboxSensors = articleSensors(true)
const handleSensors = articleSensors(false)

export function DraggableArticleRow({
  article,
  containerId,
  disabled,
  sendDisabled,
  onSendArticle,
}: DraggableArticleRowProps) {
  const selection = useContext(ArticleSelection)
  const selected =
    selection?.containerId === containerId &&
    selection.ids.includes(article.identifier)
  const articleIds = selection?.movingIds(article.identifier) ?? [
    article.identifier,
  ]
  const previewArticle = selected
    ? selection.articles.reduce(
        (newest, candidate) =>
          compareArticles(candidate, newest) > 0 ? candidate : newest,
        article,
      )
    : article
  const selectionDisabled = disabled || Boolean(article.sending_at)
  const draggable = useDraggable<ArticleDragData>({
    id: `article:${article.identifier}`,
    data: {
      kind: 'article',
      articleId: article.identifier,
      containerId,
      article,
      articleIds,
      previewArticle,
    },
    sensors: containerId === null ? inboxSensors : handleSensors,
    disabled: selectionDisabled,
  })
  const droppable = useDroppable<ArticleDropData>({
    id: `before:${containerId ?? 'source'}:${article.identifier}`,
    data: {
      kind: 'position',
      containerId,
      beforeArticleId: article.identifier,
    },
    disabled:
      containerId === null || containerId === TO_SEND_CONTAINER_KEY || disabled,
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
      data-whole-row-drag={(containerId === null && !disabled) || undefined}
      data-dragging={draggable.isDragging || undefined}
      data-selected={selected || undefined}
      onClick={(event) => {
        const target = event.target as HTMLElement
        if (
          selectionDisabled ||
          !(event.ctrlKey || event.metaKey) ||
          target.closest('a, select, [data-card-actions]') ||
          (target.closest('button') &&
            !target.closest('[data-selection-handle]'))
        )
          return
        selection?.select(containerId, article.identifier, true)
      }}
      onKeyDown={(event) => {
        if (
          !selectionDisabled &&
          event.key === 'Enter' &&
          (event.ctrlKey || event.metaKey) &&
          (event.target as HTMLElement).matches('[data-selection-handle]')
        ) {
          event.preventDefault()
          selection?.select(containerId, article.identifier, true)
        }
      }}
    >
      <ArticleRow
        article={article}
        dragHandleRef={(element) => draggable.handleRef(element)}
        sendDisabled={sendDisabled}
        onSend={onSendArticle}
        selected={Boolean(selected)}
        selectionCount={selected ? articleIds.length : 0}
      />
      {draggable.isDragging && articleIds.length > 1 ? (
        <span className={dragCount}>{articleIds.length} articles</span>
      ) : null}
    </li>
  )
}

const rowContainer = css({
  listStyle: 'none',
  minWidth: '0',
  position: 'relative',
  '&[data-selected] > article': {
    outline: '2px solid',
    outlineColor: 'w2k.button.focus.ring',
    outlineOffset: '-2px',
  },
  '&[data-whole-row-drag]': {
    cursor: 'grab',
    '&:active': { cursor: 'grabbing' },
  },
  '&[data-dragging]': {
    bg: 'w2k.surface.default',
    opacity: '1',
    zIndex: '2',
  },
})

const dragCount = css({
  position: 'absolute',
  bottom: '4px',
  right: '8px',
  bg: 'w2k.surface.default',
  color: 'w2k.text.primary',
  textStyle: 'w2k.tight.caption',
  padding: '2px 6px',
  border: '1px solid',
  borderColor: 'w2k.border.default',
  borderRadius: 'w2k.sm',
})
