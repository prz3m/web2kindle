import type { ArticleSummary } from '../../api/types'
import { compareArticles } from './groupArticles'
import { TO_SEND_CONTAINER_KEY } from './queueMove'
import type { ArticleDragData, ArticleDropData } from './DraggableArticleRow'

export function articleDropPosition(
  articles: ArticleSummary[],
  containerId: string | null,
  source?: ArticleDragData,
  target?: ArticleDropData,
): ArticleDropData | undefined {
  if (
    source?.kind !== 'article' ||
    !target ||
    target.containerId !== containerId
  )
    return
  if (
    source.containerId === containerId &&
    (containerId === null || containerId === TO_SEND_CONTAINER_KEY)
  )
    return

  let beforeArticleId = target.beforeArticleId
  if (containerId === null) {
    beforeArticleId = articles.find(
      (article) =>
        compareArticles(source.previewArticle ?? source.article, article) > 0,
    )?.identifier
  } else if (containerId === TO_SEND_CONTAINER_KEY) {
    beforeArticleId = undefined
  }
  let index = beforeArticleId
    ? articles.findIndex((article) => article.identifier === beforeArticleId)
    : articles.length
  if (index < 0) {
    index = articles.length
    beforeArticleId = undefined
  }
  if (source.containerId === containerId) {
    const selected = new Set(source.articleIds ?? [source.articleId])
    beforeArticleId = articles
      .slice(index)
      .find((article) => !selected.has(article.identifier))?.identifier
    const remaining = articles.filter(
      (article) => !selected.has(article.identifier),
    )
    const insertion = beforeArticleId
      ? remaining.findIndex((article) => article.identifier === beforeArticleId)
      : remaining.length
    const reordered = [...remaining]
    reordered.splice(
      insertion,
      0,
      ...articles.filter((article) => selected.has(article.identifier)),
    )
    if (
      reordered.every(
        (article, position) =>
          article.identifier === articles[position].identifier,
      )
    )
      return
  }

  return { kind: 'position', containerId, beforeArticleId }
}
