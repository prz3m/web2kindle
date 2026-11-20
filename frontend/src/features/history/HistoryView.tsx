import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { css } from 'styled-system/css'
import { apiClient } from '../../api/client'
import type { SentBundle } from '../../api/types'

const PAGE_SIZE = 50

function dateLabel(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function safeUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.href
      : undefined
  } catch {
    return undefined
  }
}

function DeliveryCard({ delivery }: { delivery: SentBundle }) {
  const title =
    delivery.title ||
    (delivery.articles.length === 1
      ? delivery.articles[0].title
      : 'Untitled delivery')
  return (
    <details className={card}>
      <summary className={summary}>
        <time className={date} dateTime={delivery.sent_at}>
          {dateLabel(delivery.sent_at)}
        </time>
        <span className={titleStyle}>{title}</span>
        <span className={sentBadge}>Sent</span>
        <ChevronDown size={16} className={chevron} aria-hidden="true" />
      </summary>
      <div className={detailsStyle}>
        {delivery.articles.map((article) => {
          const href = safeUrl(article.source_url)
          return (
            <div
              className={
                delivery.articles.length > 1 ? articleRow : singleArticleRow
              }
              key={article.identifier}
            >
              {delivery.articles.length > 1 && <span>{article.title}</span>}
              {href ? (
                <a href={href} target="_blank" rel="noreferrer">
                  {article.source_url}
                </a>
              ) : (
                <span>{article.source_url}</span>
              )}
              <span className={date}>
                Added{' '}
                <time dateTime={article.captured_at}>
                  {dateLabel(article.captured_at)}
                </time>
              </span>
            </div>
          )
        })}
      </div>
    </details>
  )
}

export function HistoryView({ refreshKey }: { refreshKey: number }) {
  const [page, setPage] = useState(1)
  const {
    data: deliveries,
    error,
    refetch,
  } = useQuery({
    queryKey: ['history', refreshKey],
    queryFn: async ({ signal }) => {
      const { bundles } = await apiClient.history(signal)
      return [...bundles].sort(
        (a, b) =>
          b.sent_at.localeCompare(a.sent_at) ||
          b.bundle_id.localeCompare(a.bundle_id),
      )
    },
  })

  const total = deliveries?.length ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const current = Math.min(page, pages)
  const first = (current - 1) * PAGE_SIZE
  return (
    <section aria-labelledby="history-heading" className={pageStyle}>
      <header className={header}>
        <div className={heading}>
          <h1 id="history-heading">History</h1>
          {deliveries && (
            <span>
              {total} {total === 1 ? 'delivery' : 'deliveries'}
            </span>
          )}
        </div>
        <span className={sortLabel}>
          Newest first <ChevronDown size={16} aria-hidden="true" />
        </span>
      </header>
      {!deliveries && !error && <p role="status">Loading history…</p>}
      {error && (
        <div role="alert" className={errorStyle}>
          <span>
            {error instanceof Error
              ? error.message
              : 'History could not be loaded'}
          </span>{' '}
          <button type="button" onClick={() => void refetch()}>
            Retry
          </button>
        </div>
      )}
      {!error && deliveries && total === 0 && <p>No deliveries yet.</p>}
      {!error && deliveries && (
        <div className={cards}>
          {deliveries.slice(first, first + PAGE_SIZE).map((delivery) => (
            <DeliveryCard key={delivery.bundle_id} delivery={delivery} />
          ))}
        </div>
      )}
      {!error && total > 0 && (
        <nav className={pagination} aria-label="History pages">
          <span>
            Showing {first + 1}–{Math.min(first + PAGE_SIZE, total)} of {total}
          </span>
          <div className={paginationButtons}>
            <button
              type="button"
              aria-label="Previous page"
              disabled={current === 1}
              onClick={() => setPage(current - 1)}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <span aria-current="page">{current}</span>
            <span>of {pages}</span>
            <button
              type="button"
              aria-label="Next page"
              disabled={current === pages}
              onClick={() => setPage(current + 1)}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        </nav>
      )}
    </section>
  )
}

const pageStyle = css({
  display: 'grid',
  gap: 'w2k.20',
  color: 'w2k.text.primary',
})
const header = css({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 'w2k.16',
  flexWrap: 'wrap',
})
const heading = css({
  display: 'flex',
  alignItems: 'baseline',
  gap: 'w2k.16',
  '& h1': {
    margin: '0',
    textStyle: 'w2k.heading.section',
    color: 'w2k.text.heading',
  },
  '& span': { textStyle: 'w2k.meta', color: 'w2k.text.secondary' },
})
const sortLabel = css({
  display: 'flex',
  alignItems: 'center',
  gap: 'w2k.8',
  color: 'w2k.action.primary',
  textStyle: 'w2k.body.small',
})
const cards = css({ display: 'grid', gap: 'w2k.8' })
const card = css({
  bg: 'w2k.surface.subtle',
  borderWidth: '1px',
  borderColor: 'w2k.border.default',
  borderRadius: 'w2k.md',
  padding: 'w2k.8',
})
const summary = css({
  display: 'grid',
  gridTemplateColumns: '208px minmax(0, 1fr) auto auto',
  gap: 'w2k.8',
  alignItems: 'center',
  cursor: 'pointer',
  listStyle: 'none',
  '&::-webkit-details-marker': { display: 'none' },
  _focusVisible: {
    outline: '2px solid',
    outlineColor: 'w2k.button.focus.ring',
  },
  '@media (max-width: 600px)': {
    gridTemplateColumns: 'minmax(0, 1fr) auto auto',
    '& > time': { gridColumn: '1 / -1' },
  },
})
const titleStyle = css({
  color: 'w2k.text.primary',
  textStyle: 'w2k.navigation',
  overflowWrap: 'anywhere',
})
const date = css({ color: 'w2k.text.secondary', textStyle: 'w2k.body.small' })
const sentBadge = css({
  bg: 'w2k.status.success.bg',
  color: 'w2k.status.success.text',
  borderRadius: 'w2k.pill',
  paddingInline: 'w2k.8',
  textStyle: 'w2k.caption',
})
const chevron = css({
  color: 'w2k.action.primary',
  'details[open] &': { transform: 'rotate(180deg)' },
})
const detailsStyle = css({
  bg: 'w2k.surface.muted',
  borderRadius: 'w2k.md',
  marginTop: 'w2k.16',
  padding: 'w2k.8',
  display: 'grid',
  gap: 'w2k.8',
})
const articleRow = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) 12rem',
  gap: 'w2k.20',
  alignItems: 'baseline',
  textStyle: 'w2k.body.small',
  '& > *': { minWidth: '0', overflowWrap: 'anywhere' },
  '& a': { color: 'w2k.action.primary' },
  '@media (max-width: 700px)': {
    gridTemplateColumns: 'minmax(0, 1fr)',
    gap: 'w2k.8',
  },
})
const singleArticleRow = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) max-content',
  gap: 'w2k.20',
  alignItems: 'baseline',
  textStyle: 'w2k.body.small',
  '& > *': { minWidth: '0', overflowWrap: 'anywhere' },
  '& a': { color: 'w2k.action.primary' },
  '@media (max-width: 700px)': {
    gridTemplateColumns: 'minmax(0, 1fr)',
    gap: 'w2k.8',
  },
})
const pagination = css({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 'w2k.16',
  color: 'w2k.text.secondary',
  textStyle: 'w2k.caption',
})
const paginationButtons = css({
  display: 'flex',
  alignItems: 'center',
  gap: 'w2k.8',
  '& button': { color: 'w2k.action.primary', cursor: 'pointer' },
  '& button:disabled': { opacity: '0.4', cursor: 'default' },
  '& [aria-current]': {
    borderWidth: '1px',
    borderColor: 'w2k.border.default',
    borderRadius: 'w2k.sm',
    paddingInline: 'w2k.8',
  },
})
const errorStyle = css({
  display: 'flex',
  gap: 'w2k.16',
  '& button': { textDecoration: 'underline', cursor: 'pointer' },
})
