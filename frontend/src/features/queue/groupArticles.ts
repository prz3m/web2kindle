import type { ArticleSummary } from '../../api/types'

export type ArticleGroup = {
  host: string | null
  label: string
  articles: ArticleSummary[]
}

export function groupArticles(articles: ArticleSummary[], newestFirst = false): ArticleGroup[] {
  const groups = new Map<string, ArticleGroup>()
  for (const article of [...articles].sort((left, right) => newestFirst ? compareArticles(right, left) : compareArticles(left, right))) {
    const key = article.source_host ?? ''
    const group = groups.get(key) ?? {
      host: article.source_host,
      label: article.source_host ?? 'Unknown source',
      articles: []
    }
    group.articles.push(article)
    groups.set(key, group)
  }
  return [...groups.values()].sort((left, right) => left.label.localeCompare(right.label))
}

export function compareArticles(left: ArticleSummary, right: ArticleSummary): number {
  return left.captured_at.localeCompare(right.captured_at) || left.identifier.localeCompare(right.identifier)
}

export function safeSourceHref(sourceUrl: string): string | undefined {
  try {
    const url = new URL(sourceUrl)
    return url.protocol === 'http:' || url.protocol === 'https:' ? sourceUrl : undefined
  } catch {
    return undefined
  }
}
