import { useDroppable } from '@dnd-kit/react'
import { css } from 'styled-system/css'
import type { ArticleDropData } from './DraggableArticleRow'

export function DropPlaceholder({
  destination,
  count = 1,
}: {
  destination: ArticleDropData
  count?: number
}) {
  const drop = useDroppable<ArticleDropData>({
    id: `preview:${destination.containerId ?? 'inbox'}`,
    data: destination,
  })
  return (
    <li
      ref={drop.ref}
      className={placeholder}
      data-drop-placeholder
      aria-hidden="true"
    >
      {count > 1 ? `${count} articles` : null}
    </li>
  )
}

const placeholder = css({
  minHeight: '91px',
  border: '1px dashed',
  borderColor: 'w2k.border.default',
  borderRadius: 'w2k.sm',
  listStyle: 'none',
  display: 'grid',
  placeItems: 'center',
  color: 'w2k.text.secondary',
  textStyle: 'w2k.tight.caption',
})
