import { ExternalLink, GripVertical } from 'lucide-react'
import { css } from 'styled-system/css'
import type { ArticleSummary } from '../../api/types'
import { safeSourceHref } from './groupArticles'

type Props = {
  article: ArticleSummary
  showActions?: boolean
  sourceLabel?: string
  sendDisabled?: boolean
  onSend?: (identifier: string) => void
  onRemove?: (identifier: string) => void
  dragHandleRef?: (element: HTMLButtonElement | null) => void
}

export function ArticleRow({
  article,
  sourceLabel,
  showActions = true,
  sendDisabled = false,
  onSend,
  onRemove,
  dragHandleRef
}: Props) {
  const href = safeSourceHref(article.source_url)

  return (
    <article className={`${articleRow} ${dragHandleRef ? draggableArticleRow : ''}`}>
      {dragHandleRef ? (
        <button
          type="button"
          className={dragHandle}
          aria-label={`Move ${article.title}`}
          ref={dragHandleRef}
        >
          <GripVertical size={14} aria-hidden />
        </button>
      ) : null}
      <div className={articleTitle}>
        {article.title}
        {sourceLabel ? <span className={sourceLabelClass}> · {sourceLabel}</span> : null}
      </div>
      {showActions ? <div className={articleActions}>
        {onSend && article.send_error ? (
          <button
            type="button"
            className={sendRowButton}
            disabled={sendDisabled}
            aria-label={`Retry ${article.title}`}
            onClick={() => onSend(article.identifier)}
          >
            Retry
          </button>
        ) : null}
        {onRemove ? (
          <button
            type="button"
            className={sendRowButton}
            disabled={sendDisabled}
            aria-label={`Remove ${article.title}`}
            onClick={() => onRemove(article.identifier)}
          >
            Remove
          </button>
        ) : null}
      </div> : null}
      {article.send_error ? <p role="alert" className={sourceMeta}>{article.send_error}</p> : null}
      {article.queued_for_send_at && (article.sending_at || article.send_error) ? <p className={sourceMeta}>{article.sending_at ? 'Sending…' : 'Needs attention'}</p> : null}
      <div className={dragHandleRef ? draggableArticleMeta : articleMeta}>
        {formatUtc(article.captured_at)} · {article.language}
      </div>
      {href ? (
        <a className={sourceLink} href={href} target="_blank" rel="noreferrer">
          <ExternalLink size={14} aria-hidden /> {article.source_url}
        </a>
      ) : (
        <span className={sourceMeta}>{article.source_url}</span>
      )}
    </article>
  )
}

const articleRow = css({
  alignItems: 'start',
  borderColor: 'gray.4',
  borderTopWidth: '1px',
  display: 'grid',
  columnGap: '3',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  px: '4',
  py: '3',
  rowGap: '1.5',
  transitionDuration: 'fast',
  transitionProperty: 'background-color',
  _hover: {
    bg: 'blue.a2'
  },
  '@media (max-width: 680px)': {
    gridTemplateColumns: 'minmax(0, 1fr) auto'
  }
})

const dragHandle = css({
  color: 'gray.9',
  cursor: 'grab',
  display: 'inline-flex',
  mt: '0.5',
  px: '0',
  _focusVisible: {
    focusRing: 'outside'
  }
})

const draggableArticleRow = css({
  gridTemplateColumns: 'auto minmax(0, 1fr) auto',
  '@media (max-width: 680px)': {
    gridTemplateColumns: 'auto minmax(0, 1fr) auto'
  }
})

const articleTitle = css({
  color: 'gray.12',
  fontWeight: 'semibold',
  lineHeight: '1.45',
  minWidth: '0'
})

const sourceLabelClass = css({
  color: 'gray.10',
  fontWeight: 'normal',
  textStyle: 'sm'
})

const articleActions = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '1',
  justifyContent: 'end',
  justifySelf: 'end'
})

const sendRowButton = css({
  borderColor: 'gray.6',
  borderRadius: 'l2',
  borderWidth: '1px',
  color: 'gray.12',
  px: '2.5',
  py: '1',
  textStyle: 'sm',
  transitionDuration: 'fast',
  transitionProperty: 'background-color, opacity',
  _hover: {
    bg: 'gray.a3'
  },
  _disabled: {
    cursor: 'not-allowed',
    opacity: 0.5
  },
  _focusVisible: {
    focusRing: 'outside'
  }
})

const articleMeta = css({
  color: 'gray.11',
  fontVariantNumeric: 'tabular-nums',
  gridColumn: '1',
  textStyle: 'sm',
  whiteSpace: 'nowrap',
  '@media (max-width: 680px)': {
    gridColumn: '1'
  }
})

const draggableArticleMeta = css({
  color: 'gray.11',
  fontVariantNumeric: 'tabular-nums',
  gridColumn: '2',
  textStyle: 'sm',
  whiteSpace: 'nowrap'
})

const sourceMeta = css({
  color: 'gray.10',
  gridColumn: '1 / -1',
  textStyle: 'sm'
})

const sourceLink = css({
  alignItems: 'center',
  color: 'blue.9',
  display: 'inline-flex',
  gap: '1',
  gridColumn: '1 / -1',
  textStyle: 'sm',
  textDecorationColor: 'blue.a6',
  textUnderlineOffset: '3px',
  transitionDuration: 'fast',
  transitionProperty: 'color, text-decoration-color',
  width: 'fit-content',
  wordBreak: 'break-word',
  _hover: {
    color: 'blue.10',
    textDecoration: 'underline'
  },
  _focusVisible: {
    focusRing: 'outside'
  }
})

export function formatUtc(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC'
  }).format(new Date(value))
}
