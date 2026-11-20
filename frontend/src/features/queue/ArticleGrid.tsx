import { useDragOperation } from '@dnd-kit/react'
import { css } from 'styled-system/css'
import type { ArticleSummary } from '../../api/types'
import { DraggableArticleRow } from './DraggableArticleRow'
import type { ArticleDragData, ArticleDropData } from './DraggableArticleRow'
import { articleDropPosition } from './articleDropPosition'
import { DropPlaceholder } from './DropPlaceholder'
import { EmptySection } from './QueueSection'

type ArticleGridProps = {
  articles: ArticleSummary[]
  containerId: string | null
  disabled: boolean
  onSendArticle: (identifier: string) => void
  emptyMessage: string
}

export function ArticleGrid({
  articles,
  containerId,
  disabled,
  onSendArticle,
  emptyMessage,
}: ArticleGridProps) {
  const { source, target } = useDragOperation()
  const destination = disabled
    ? undefined
    : articleDropPosition(
        articles,
        containerId,
        source?.data as ArticleDragData | undefined,
        target?.data as ArticleDropData | undefined,
      )
  const cards = articles.map((article) => (
    <DraggableArticleRow
      key={article.identifier}
      article={article}
      containerId={containerId}
      disabled={disabled}
      sendDisabled={disabled}
      onSendArticle={onSendArticle}
    />
  ))
  if (destination) {
    const index = destination.beforeArticleId
      ? articles.findIndex(
          (article) => article.identifier === destination.beforeArticleId,
        )
      : articles.length
    const count =
      (source?.data as ArticleDragData | undefined)?.articleIds?.length ?? 1
    cards.splice(
      index,
      0,
      <DropPlaceholder
        key="drop-preview"
        destination={destination}
        count={count}
      />,
    )
  }

  return cards.length ? (
    <ol className={grid}>{cards}</ol>
  ) : (
    <EmptySection>{emptyMessage}</EmptySection>
  )
}

const grid = css({
  listStyle: 'none',
  m: '0',
  p: '0',
  minWidth: '0',
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
  columnGap: 'w2k.16',
  rowGap: 'w2k.20',
  justifyItems: 'start',
  '& > li': { width: 'full', maxWidth: '480px' },
})
