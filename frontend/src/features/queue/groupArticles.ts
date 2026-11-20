import type { ArticleSummary } from '../../api/types'

export function compareArticles(
  left: ArticleSummary,
  right: ArticleSummary,
): number {
  return (
    left.captured_at.localeCompare(right.captured_at) ||
    left.identifier.localeCompare(right.identifier)
  )
}

export function safeSourceHref(sourceUrl: string): string | undefined {
  try {
    const url = new URL(sourceUrl)
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? sourceUrl
      : undefined
  } catch {
    return undefined
  }
}
