import { ArrowRightLeft, X } from 'lucide-react'
import { useContext } from 'react'
import { css } from 'styled-system/css'
import type { ArticleSummary } from '../../api/types'
import { safeSourceHref } from './groupArticles'
import { QueueActions } from './QueueActions'

type ArticleRowProps = {
  article: ArticleSummary
  sendDisabled?: boolean
  onSend?: (identifier: string) => void
  dragHandleRef?: (element: HTMLButtonElement | null) => void
  allowMove?: boolean
  selected?: boolean
  selectionCount?: number
}

export function ArticleRow({
  article,
  sendDisabled,
  onSend,
  dragHandleRef,
  allowMove = true,
  selected,
  selectionCount = 0,
}: ArticleRowProps) {
  const href = safeSourceHref(article.source_url)
  const actions = useContext(QueueActions)

  return (
    <article className={card}>
      {dragHandleRef ? (
        <button
          type="button"
          className={title}
          aria-label={`Move ${article.title}`}
          ref={dragHandleRef}
          data-selection-handle
          aria-description={`${selected ? 'Selected.' : 'Not selected.'} Ctrl or Command click to toggle selection. Use Ctrl or Command Enter from the keyboard. Drag or use the move control to move selected articles.`}
        >
          {article.title}
        </button>
      ) : (
        <div className={title}>{article.title}</div>
      )}
      <time className={date} dateTime={article.captured_at}>
        {article.captured_at.slice(0, 10)}
      </time>
      <div className={sourceContainer}>
        {href ? (
          <a
            className={source}
            href={href}
            target="_blank"
            rel="noreferrer"
            title={article.source_url}
          >
            {article.source_url}
          </a>
        ) : (
          <span className={source} title={article.source_url}>
            {article.source_url}
          </span>
        )}
      </div>

      {actions ? (
        <div className={cardActions} data-card-actions>
          {allowMove ? (
            <label className={iconControl} title="Move article">
              <ArrowRightLeft size={14} aria-hidden />
              <select
                className={destinationSelect}
                aria-label={
                  selectionCount > 1
                    ? `Move ${selectionCount} selected articles to`
                    : `Move ${article.title} to`
                }
                value=""
                disabled={actions.disabled || Boolean(article.sending_at)}
                onChange={(event) => {
                  if (event.target.value)
                    actions.move(article.identifier, event.target.value)
                }}
              >
                <option value="" disabled>
                  Move to…
                </option>
                <option value="inbox">Recent articles</option>
                <option value="to-send">Queue</option>
                {actions.bundles.map((bundle) => (
                  <option key={bundle.bundle_id} value={bundle.bundle_id}>
                    {bundle.title ?? 'Untitled bundle'}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <button
            type="button"
            className={iconControl}
            disabled={actions.disabled || Boolean(article.sending_at)}
            aria-label={`Remove ${article.title}`}
            onClick={() => actions.remove(article.identifier)}
          >
            <X size={14} aria-hidden />
          </button>
        </div>
      ) : null}

      {article.send_error ? (
        <div className={deliveryError} role="alert">
          <p>{article.send_error}</p>
          {onSend ? (
            <button
              type="button"
              disabled={sendDisabled}
              onClick={() => onSend(article.identifier)}
            >
              Retry {article.title}
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}

const card = css({
  position: 'relative',
  bg: 'w2k.surface.default',
  border: '1px solid',
  borderColor: 'w2k.border.default',
  borderRadius: 'w2k.sm',
  minWidth: '0',
  minHeight: '91px',
  display: 'grid',
  gridTemplateRows: '20px 16px 20px',
  gap: '4px',
  padding: '11px 14px 12px',
  '&:hover [data-card-actions], &:focus-within [data-card-actions]': {
    opacity: '1',
  },
  '&:hover > :first-child, &:focus-within > :first-child': {
    paddingRight: 'w2k.48',
  },
})
const title = css({
  color: 'w2k.text.primary',
  textStyle: 'w2k.tight.card-title',
  textAlign: 'left',
  display: 'block',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  minWidth: '0',
  cursor: 'grab',
  _focusVisible: {
    outline: '2px solid',
    outlineColor: 'w2k.button.focus.ring',
    outlineOffset: '2px',
  },
})
const date = css({
  color: 'w2k.text.secondary',
  textStyle: 'w2k.tight.caption',
})
const sourceContainer = css({ minWidth: '0', mt: '2px' })
const source = css({
  color: 'w2k.text.link',
  textStyle: 'w2k.tight.body',
  display: 'inline-block',
  maxWidth: '100%',
  verticalAlign: 'top',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  _hover: { textDecoration: 'underline' },
  _focusVisible: {
    outline: '2px solid',
    outlineColor: 'w2k.button.focus.ring',
  },
})
const cardActions = css({
  position: 'absolute',
  top: 'w2k.8',
  right: 'w2k.8',
  display: 'flex',
  opacity: '0',
  bg: 'w2k.surface.default',
  borderRadius: 'w2k.sm',
  '@media (hover: none)': { opacity: '1' },
})
const iconControl = css({
  color: 'w2k.icon.secondary',
  cursor: 'pointer',
  position: 'relative',
  display: 'grid',
  placeItems: 'center',
  width: '24px',
  height: '24px',
  borderRadius: 'w2k.sm',
  _hover: { bg: 'w2k.button.secondary.hover' },
  _focusVisible: {
    outline: '2px solid',
    outlineColor: 'w2k.button.focus.ring',
  },
  _focusWithin: { outline: '2px solid', outlineColor: 'w2k.button.focus.ring' },
  _disabled: { cursor: 'not-allowed', opacity: '0.5' },
})
const destinationSelect = css({
  position: 'absolute',
  inset: '0',
  width: 'full',
  opacity: '0',
  cursor: 'pointer',
})
const deliveryError = css({
  gridColumn: '1 / -1',
  color: 'w2k.status.error.text',
  textStyle: 'w2k.body.small',
  '& p': { m: '0' },
  '& button': { textDecoration: 'underline', cursor: 'pointer' },
})
