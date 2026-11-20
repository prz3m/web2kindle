import type { ReactNode, Ref } from 'react'
import { css, cx } from 'styled-system/css'
import { SectionHeading } from '../../components/penpot'

type QueueSectionProps = {
  title: string
  action?: ReactNode
  children: ReactNode
  tone?: 'muted' | 'subtle'
  dropRef?: Ref<HTMLElement>
  source?: boolean
  last?: boolean
}

export function QueueSection({
  title,
  action,
  children,
  tone = 'muted',
  dropRef,
  source,
  last,
}: QueueSectionProps) {
  return (
    <section
      ref={dropRef}
      aria-label={title}
      tabIndex={-1}
      className={cx(section, tone === 'subtle' ? subtle : muted)}
      data-source-drop={source || undefined}
      data-last={last || undefined}
    >
      <div className={content}>
        <div className={header}>
          <SectionHeading title={title} action={action} />
        </div>
        {children}
      </div>
    </section>
  )
}

export function EmptySection({ children }: { children: ReactNode }) {
  return <p className={empty}>{children}</p>
}

const section = css({
  px: 'clamp(16px, 4vw, 48px)',
  py: 'w2k.20',
  minWidth: '0',
  position: 'relative',
  _after: {
    content: '""',
    position: 'absolute',
    bottom: '0',
    left: '0',
    right: '0',
    height: '1px',
    bg: 'w2k.border.default',
    pointerEvents: 'none',
  },
  '&[data-last]::after': { display: 'none' },
})
const content = css({
  display: 'grid',
  gap: 'w2k.20',
  width: 'full',
  minWidth: '0',
  maxWidth: '1440px',
  marginInline: 'auto',
})
const muted = css({ bg: 'w2k.surface.muted' })
const subtle = css({ bg: 'w2k.surface.subtle' })
const header = css({
  minHeight: '32px',
  display: 'grid',
  alignItems: 'center',
})
const empty = css({
  color: 'w2k.text.secondary',
  textStyle: 'w2k.body.small',
  m: '0',
  minHeight: '91px',
  display: 'grid',
  placeItems: 'center',
  textAlign: 'center',
})
