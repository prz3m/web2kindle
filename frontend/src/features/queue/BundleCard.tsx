import { useDroppable } from '@dnd-kit/react'
import { Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { css } from 'styled-system/css'
import type { DraftBundleSummary } from '../../api/types'
import { DesignButton } from '../../components/penpot'
import { ArticleGrid } from './ArticleGrid'
import type { ArticleDropData } from './DraggableArticleRow'

type BundleCardProps = {
  bundle: DraftBundleSummary
  dragDisabled: boolean
  newlyCreated: boolean
  sendDisabled: boolean
  onSendBundle: (bundleId: string) => void
  onSendArticle: (articleId: string) => void
  onRename: (bundleId: string, title: string) => Promise<boolean>
  onDelete: (bundleId: string) => Promise<boolean>
  onInitialEditComplete: () => void
}

function focusInput(input: HTMLInputElement | null) {
  input?.focus()
  input?.scrollIntoView?.({ block: 'nearest' })
}

export function BundleCard({
  bundle,
  dragDisabled,
  newlyCreated,
  sendDisabled,
  onSendBundle,
  onSendArticle,
  onRename,
  onDelete,
  onInitialEditComplete,
}: BundleCardProps) {
  const [editing, setEditing] = useState(newlyCreated)
  const [draftTitle, setDraftTitle] = useState(bundle.title ?? '')
  const [nameError, setNameError] = useState<string>()
  const [saving, setSaving] = useState(false)
  const suppressBlur = useRef(false)
  const titleButton = useRef<HTMLButtonElement>(null)
  const drop = useDroppable<ArticleDropData>({
    id: `end:${bundle.bundle_id}`,
    data: { kind: 'position', containerId: bundle.bundle_id },
    disabled: dragDisabled,
  })
  const title = bundle.title ?? 'Untitled bundle'

  async function commitTitle() {
    if (saving || suppressBlur.current) return
    const trimmed = draftTitle.trim()
    if (!trimmed) {
      if (newlyCreated)
        setNameError('Enter a bundle name or press Escape to cancel.')
      else {
        setEditing(false)
        requestAnimationFrame(() => titleButton.current?.focus())
      }
      return
    }
    setSaving(true)
    setNameError(undefined)
    const saved = await onRename(bundle.bundle_id, trimmed)
    setSaving(false)
    if (saved) {
      setEditing(false)
      onInitialEditComplete()
      requestAnimationFrame(() => titleButton.current?.focus())
    }
  }

  async function cancelEditing() {
    suppressBlur.current = true
    setNameError(undefined)
    if (newlyCreated) {
      if (await onDelete(bundle.bundle_id)) onInitialEditComplete()
    } else {
      setEditing(false)
      requestAnimationFrame(() => titleButton.current?.focus())
    }
    suppressBlur.current = false
  }

  return (
    <section aria-label={title} tabIndex={-1} ref={drop.ref} className={card}>
      <div className={header}>
        <div className={titleArea}>
          {editing ? (
            <div>
              <input
                ref={focusInput}
                className={renameInput}
                aria-label="Bundle title"
                placeholder="Bundle name"
                value={draftTitle}
                disabled={saving}
                aria-invalid={Boolean(nameError)}
                onChange={(event) => {
                  setDraftTitle(event.target.value)
                  setNameError(undefined)
                }}
                onBlur={() => void commitTitle()}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    event.currentTarget.blur()
                  }
                  if (event.key === 'Escape') {
                    event.preventDefault()
                    void cancelEditing()
                  }
                }}
              />
              {nameError ? (
                <p role="alert" className={error}>
                  {nameError}
                </p>
              ) : null}
            </div>
          ) : (
            <h3 className={heading}>
              <button
                type="button"
                ref={titleButton}
                className={titleControl}
                aria-label={`Rename bundle ${title}`}
                disabled={dragDisabled}
                title="Rename bundle"
                onClick={() => {
                  setDraftTitle(bundle.title ?? '')
                  setEditing(true)
                }}
              >
                {title}
              </button>
            </h3>
          )}
        </div>
        <div className={actions}>
          <button
            type="button"
            className={deleteButton}
            aria-label={`Delete bundle ${title}`}
            title="Delete bundle and return its articles to Recent articles"
            disabled={dragDisabled || saving}
            onClick={() => void onDelete(bundle.bundle_id)}
          >
            <Trash2 size={16} aria-hidden />
          </button>
          <DesignButton
            variant="primary"
            aria-label={`Send bundle ${title}`}
            disabled={
              sendDisabled || dragDisabled || bundle.article_count === 0
            }
            onClick={() => onSendBundle(bundle.bundle_id)}
          >
            Send
          </DesignButton>
        </div>
      </div>
      <ArticleGrid
        articles={bundle.articles}
        containerId={bundle.bundle_id}
        disabled={dragDisabled}
        onSendArticle={onSendArticle}
        emptyMessage="Drag articles here or use an article’s move control."
      />
    </section>
  )
}

const card = css({
  bg: 'w2k.surface.default',
  border: '1px solid',
  borderColor: 'w2k.border.default',
  borderRadius: 'w2k.sm',
  display: 'grid',
  gap: 'w2k.16',
  padding: '15px',
  minWidth: '0',
})
const header = css({
  display: 'flex',
  alignItems: 'center',
  gap: 'w2k.16',
  justifyContent: 'space-between',
  minHeight: '32px',
})
const titleArea = css({ minWidth: '0', flex: '1' })
const heading = css({ m: '0', textStyle: 'w2k.tight.card-title' })
const titleControl = css({
  display: 'block',
  maxWidth: 'full',
  color: 'w2k.text.primary',
  textStyle: 'w2k.tight.card-title',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  cursor: 'text',
  _focusVisible: {
    outline: '2px solid',
    outlineColor: 'w2k.button.focus.ring',
    outlineOffset: '2px',
  },
})
const actions = css({
  display: 'flex',
  alignItems: 'center',
  gap: 'w2k.16',
  flexShrink: '0',
})
const deleteButton = css({
  display: 'grid',
  placeItems: 'center',
  color: 'w2k.icon.secondary',
  cursor: 'pointer',
  width: '16px',
  height: '32px',
  _focusVisible: {
    outline: '2px solid',
    outlineColor: 'w2k.button.focus.ring',
    outlineOffset: '2px',
  },
  _disabled: { opacity: '0.5', cursor: 'not-allowed' },
})
const renameInput = css({
  bg: 'w2k.surface.default',
  border: '1px solid',
  borderColor: 'w2k.border.default',
  borderRadius: 'w2k.sm',
  color: 'w2k.text.primary',
  textStyle: 'w2k.tight.card-title',
  px: 'w2k.8',
  height: '32px',
  width: 'full',
  _focusVisible: {
    outline: '2px solid',
    outlineColor: 'w2k.button.focus.ring',
  },
})
const error = css({
  color: 'w2k.status.error.text',
  textStyle: 'w2k.body.small',
  m: '0',
})
