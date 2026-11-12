import { Send, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { css } from 'styled-system/css'
import type { DraftBundleSummary } from '../../api/types'
import { BundleEndDropZone, DraggableArticleRow } from './DraggableArticleRow'
import { formatCount } from './formatCount'

type Props = {
  bundle: DraftBundleSummary
  dragDisabled: boolean
  dropTarget: boolean
  newlyCreated: boolean
  sendDisabled: boolean
  onSendBundle: (bundleId: string) => void
  onSendArticle: (articleId: string) => void
  onRemoveArticle: (articleId: string) => void
  onRename: (bundleId: string, title: string) => Promise<boolean>
  onDelete: (bundleId: string) => Promise<boolean>
  onInitialEditComplete: () => void
}

export function BundleCard({
  bundle,
  dragDisabled,
  dropTarget,
  newlyCreated,
  sendDisabled,
  onSendBundle,
  onSendArticle,
  onRemoveArticle,
  onRename,
  onDelete,
  onInitialEditComplete
}: Props) {
  const [editing, setEditing] = useState(newlyCreated)
  const [draftTitle, setDraftTitle] = useState(bundle.title ?? '')
  const [nameError, setNameError] = useState<string>()
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const suppressBlurRef = useRef(false)

  function startEditing() {
    if (dragDisabled) return
    setDraftTitle(bundle.title ?? '')
    setEditing(true)
  }

  useEffect(() => {
    if (!newlyCreated) return
    setEditing(true)
    setDraftTitle('')
  }, [newlyCreated])

  useEffect(() => {
    if (!editing) return
    inputRef.current?.focus()
    inputRef.current?.closest('section')?.scrollIntoView?.({ block: 'nearest' })
  }, [editing])

  async function commitTitle() {
    const title = draftTitle.trim()
    if (!title) {
      if (newlyCreated) {
        setNameError('Enter a bundle name or press Escape to cancel.')
      } else {
        setDraftTitle(bundle.title ?? '')
        setEditing(false)
      }
      return
    }

    setSaving(true)
    setNameError(undefined)
    const saved = await onRename(bundle.bundle_id, title)
    setSaving(false)
    if (saved) {
      setEditing(false)
      onInitialEditComplete()
    }
  }

  async function cancelEditing() {
    suppressBlurRef.current = true
    setNameError(undefined)
    if (newlyCreated) {
      const deleted = await onDelete(bundle.bundle_id)
      if (deleted) onInitialEditComplete()
    } else {
      setDraftTitle(bundle.title ?? '')
      setEditing(false)
    }
    queueMicrotask(() => {
      suppressBlurRef.current = false
    })
  }

  return (
    <section
      aria-label={bundle.title ?? 'Untitled bundle'}
      className={card}
      data-drop-target={dropTarget || undefined}
    >
      <div className={cardHeader}>
        <div className={titleArea}>
          {editing ? (
            <div className={renameField}>
              <input
                ref={inputRef}
                className={renameInput}
                aria-label="Bundle title"
                placeholder="Bundle name"
                value={draftTitle}
                disabled={saving}
                onChange={(event) => {
                  setDraftTitle(event.target.value)
                  setNameError(undefined)
                }}
                onBlur={() => {
                  if (!suppressBlurRef.current) void commitTitle()
                }}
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
              {nameError ? <span className={nameErrorText}>{nameError}</span> : null}
            </div>
          ) : (
            <>
              <h2 className={cardTitle} onDoubleClick={startEditing}>
                {bundle.title ?? 'Untitled bundle'}
              </h2>
              <span className={cardMeta}>{formatCount(bundle.article_count, 'article')}</span>
            </>
          )}
        </div>
        <div className={cardActions}>
          {!editing ? (
            <button
              type="button"
              className={cardButton}
              disabled={dragDisabled}
              onClick={startEditing}
            >
              Rename
            </button>
          ) : null}
          <button
            type="button"
            className={cardButton}
            disabled={sendDisabled || dragDisabled || bundle.article_count === 0}
            aria-label={`Send bundle ${bundle.title ?? 'Untitled bundle'}`}
            onClick={() => onSendBundle(bundle.bundle_id)}
          >
            <Send size={14} aria-hidden /> Send
          </button>
          <button
            type="button"
            className={cardButton}
            disabled={dragDisabled || saving}
            aria-label={`Delete bundle ${bundle.title ?? 'Untitled bundle'}`}
            title="Delete bundle and return its articles to the source inbox"
            onClick={() => void onDelete(bundle.bundle_id)}
          >
            <Trash2 size={14} aria-hidden />
          </button>
        </div>
      </div>
      <ol className={orderList}>
        {bundle.articles.map((article) => (
          <DraggableArticleRow
            key={article.identifier}
            article={article}
            containerId={bundle.bundle_id}
            disabled={dragDisabled}
            sendDisabled={sendDisabled}
            onSendArticle={onSendArticle}
            onRemoveArticle={onRemoveArticle}
          />
        ))}
        <BundleEndDropZone
          bundleId={bundle.bundle_id}
          disabled={dragDisabled}
          empty={bundle.article_count === 0}
        />
      </ol>
    </section>
  )
}

const card = css({
  bg: 'white',
  borderColor: 'gray.5',
  borderRadius: 'l3',
  borderWidth: '1px',
  display: 'grid',
  gridTemplateRows: 'auto minmax(0, 1fr)',
  height: '31rem',
  minWidth: '0',
  overflow: 'hidden',
  transitionDuration: 'fast',
  transitionProperty: 'border-color, transform',
  '&[data-drop-target]': {
    borderColor: 'blue.8',
  }
})

const cardHeader = css({
  alignItems: 'flex-start',
  bg: 'gray.2',
  borderBottomColor: 'gray.4',
  borderBottomWidth: '1px',
  display: 'flex',
  gap: '2',
  minHeight: '15',
  px: '3.5',
  py: '3'
})

const titleArea = css({
  alignItems: 'baseline',
  display: 'flex',
  flex: '1',
  flexWrap: 'wrap',
  gap: '2',
  minWidth: '0'
})

const cardTitle = css({
  color: 'gray.12',
  fontSize: 'md',
  fontWeight: 'semibold',
  lineClamp: '1',
  margin: '0'
})

const cardMeta = css({
  color: 'gray.10',
  flexShrink: '0',
  textStyle: 'xs'
})

const cardActions = css({
  display: 'flex',
  flexShrink: '0',
  gap: '1.5'
})

const cardButton = css({
  alignItems: 'center',
  borderColor: 'gray.6',
  borderRadius: 'l2',
  borderWidth: '1px',
  color: 'gray.12',
  display: 'inline-flex',
  gap: '1',
  px: '2',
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

const renameField = css({
  display: 'grid',
  gap: '1',
  minWidth: '0',
  width: 'full'
})

const renameInput = css({
  bg: 'white',
  borderColor: 'blue.7',
  borderRadius: 'l2',
  borderWidth: '1px',
  minWidth: '0',
  px: '2',
  py: '1',
  textStyle: 'sm',
  width: 'full',
  _focusVisible: {
    focusRing: 'outside'
  }
})

const nameErrorText = css({
  color: 'red.10',
  textStyle: 'xs'
})

const orderList = css({
  alignContent: 'start',
  display: 'flex',
  flexDirection: 'column',
  listStyle: 'none',
  margin: '0',
  minHeight: '0',
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  padding: '0'
})
