import {
  useId,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react'
import { ChevronDown, Trash2 } from 'lucide-react'
import { css } from 'styled-system/css'

export function DesignButton({
  variant = 'secondary',
  loading = false,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary'
  loading?: boolean
}) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${button} ${variant === 'primary' ? primaryButton : secondaryButton} ${props.className ?? ''}`}
    >
      {loading ? 'Loading…' : children}
    </button>
  )
}

export function NavigationItem({
  href,
  active,
  children,
}: {
  href: string
  active?: boolean
  children: ReactNode
}) {
  return (
    <a
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`${navigationItem} ${active ? navigationActive : ''}`}
    >
      {children}
    </a>
  )
}

export function DesignNavbar({ active }: { active: 'queue' | 'history' }) {
  return (
    <nav className={navbar} aria-label="Main navigation">
      <a href="/" className={brand}>
        web<span>2</span>kindle
      </a>
      <div className={navigationLinks}>
        <NavigationItem href="/" active={active === 'queue'}>
          Queue
        </NavigationItem>
        <NavigationItem href="/history" active={active === 'history'}>
          History
        </NavigationItem>
      </div>
    </nav>
  )
}

export function DesignFooter({
  year = new Date().getFullYear(),
}: {
  year?: number
}) {
  return <footer className={footer}>© {year} web2kindle</footer>
}

export function SectionHeading({
  title,
  meta,
  action,
}: {
  title: string
  meta?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className={sectionHeading}>
      <div className={headingLabel}>
        <h2>{title}</h2>
        {meta && <span>{meta}</span>}
      </div>
      {action}
    </div>
  )
}

export function Section({
  title,
  meta,
  action,
  children,
  tone = 'muted',
}: {
  title: string
  meta?: ReactNode
  action?: ReactNode
  children: ReactNode
  tone?: 'muted' | 'subtle'
}) {
  return (
    <section className={`${section} ${tone === 'muted' ? muted : subtle}`}>
      <SectionHeading title={title} meta={meta} action={action} />
      {children}
    </section>
  )
}

export function SectionContent({ children }: { children: ReactNode }) {
  return <div className={articleGrid}>{children}</div>
}

export function QueueItem({
  title,
  date,
  url,
}: {
  title: string
  date: string
  url: string
}) {
  return (
    <article className={queueItem}>
      <div className={queueTitle}>{title}</div>
      <time className={queueDate}>{date}</time>
      <span className={queueUrl} title={url}>
        {url}
      </span>
    </article>
  )
}

export function BatchCard({
  title,
  children,
  onDelete,
  onSend,
  sendDisabled,
}: {
  title: string
  children: ReactNode
  onDelete?: () => void
  onSend?: () => void
  sendDisabled?: boolean
}) {
  return (
    <article className={batchCard}>
      <div className={batchHeader}>
        <h3>{title}</h3>
        <div className={batchActions}>
          {onDelete && (
            <button
              type="button"
              className={iconButton}
              onClick={onDelete}
              aria-label={`Delete ${title}`}
            >
              <Trash2 size={16} />
            </button>
          )}
          {onSend && (
            <DesignButton
              variant="primary"
              onClick={onSend}
              disabled={sendDisabled}
            >
              Send
            </DesignButton>
          )}
        </div>
      </div>
      <SectionContent>{children}</SectionContent>
    </article>
  )
}

export function StatusBadge({
  status,
}: {
  status: 'batch' | 'sent' | 'failed'
}) {
  return (
    <span
      className={`${badge} ${status === 'sent' ? badgeSent : status === 'failed' ? badgeFailed : badgeBatch}`}
    >
      {status === 'batch' ? 'Batch' : status === 'sent' ? 'Sent' : 'Failed'}
    </span>
  )
}

export type HistoryArticle = { title?: string; url: string; added: string }
export function BatchArticleRow({ title, url, added }: HistoryArticle) {
  let href: string | undefined
  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:')
      href = parsed.href
  } catch {
    /* Render invalid URLs as text. */
  }
  return (
    <div className={historyDetailRow}>
      {title && <span>{title}</span>}
      {href ? (
        <a href={href} target="_blank" rel="noreferrer">
          {url}
        </a>
      ) : (
        <span>{url}</span>
      )}
      <span className={historyAdded}>Added {added}</span>
    </div>
  )
}

export function HistoryCard({
  title,
  date,
  status,
  articles,
  batch = false,
  defaultExpanded = false,
}: {
  title: string
  date: string
  status: 'sent' | 'failed'
  articles: HistoryArticle[]
  batch?: boolean
  defaultExpanded?: boolean
}) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  const id = useId()
  return (
    <article className={historyCard}>
      <button
        type="button"
        className={historyTrigger}
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded(!expanded)}
      >
        <span className={historyDate}>{date}</span>
        <span className={historyTitle}>
          {title} {batch && <StatusBadge status="batch" />}
        </span>
        <StatusBadge status={status} />
        <ChevronDown
          size={16}
          className={expanded ? chevronOpen : ''}
          aria-hidden="true"
        />
      </button>
      <div id={id} hidden={!expanded} className={historyDetails}>
        {articles.map((article, index) => (
          <BatchArticleRow key={`${article.url}-${index}`} {...article} />
        ))}
      </div>
    </article>
  )
}

export function Snackbar({ children }: { children: ReactNode }) {
  return (
    <div className={snackbar} role="status">
      {children}
    </div>
  )
}

const button = css({
  borderRadius: 'w2k.sm',
  borderWidth: '1px',
  cursor: 'pointer',
  minHeight: '32px',
  px: 'w2k.16',
  textStyle: 'w2k.button',
  transition: 'background-color 150ms',
  _focusVisible: {
    outline: '2px solid',
    outlineColor: 'w2k.button.focus.ring',
    outlineOffset: '2px',
  },
  _disabled: {
    bg: 'w2k.button.disabled.background',
    color: 'w2k.button.disabled.text',
    cursor: 'not-allowed',
    borderColor: 'transparent',
  },
})
const primaryButton = css({
  bg: 'w2k.action.primary',
  borderColor: 'w2k.action.primary',
  color: 'w2k.text.inverse',
  _hover: { bg: 'w2k.button.primary.hover' },
  _active: { bg: 'w2k.button.primary.pressed' },
})
const secondaryButton = css({
  bg: 'w2k.surface.default',
  borderColor: 'w2k.border.default',
  color: 'w2k.text.primary',
  _hover: { bg: 'w2k.button.secondary.hover' },
  _active: { bg: 'w2k.button.secondary.pressed' },
})
const navbar = css({
  alignItems: 'center',
  bg: 'w2k.surface.brand',
  display: 'flex',
  justifyContent: 'space-between',
  px: 'w2k.48',
  minHeight: '50px',
  '@media (max-width: 600px)': { px: 'w2k.16' },
})
const brand = css({
  color: 'w2k.text.inverse',
  textDecoration: 'none',
  textStyle: 'w2k.brand',
  '& span': { color: 'w2k.brand.accent' },
})
const navigationLinks = css({
  alignSelf: 'stretch',
  display: 'flex',
  gap: 'w2k.20',
})
const navigationItem = css({
  alignItems: 'center',
  borderBottom: '3px solid transparent',
  color: 'w2k.text.inverse',
  display: 'flex',
  paddingTop: '3px',
  textDecoration: 'none',
  textStyle: 'w2k.navigation',
  _focusVisible: {
    outline: '2px solid',
    outlineColor: 'w2k.navigation.active',
  },
})
const navigationActive = css({
  color: 'w2k.navigation.active',
  borderBottomColor: 'w2k.navigation.active',
})
const footer = css({
  alignItems: 'center',
  bg: 'w2k.surface.footer',
  borderTopWidth: '1px',
  borderColor: 'w2k.border.default',
  color: 'w2k.text.secondary',
  display: 'flex',
  justifyContent: 'center',
  minHeight: '48px',
  textAlign: 'center',
  textStyle: 'w2k.caption',
})
const section = css({
  borderBottomWidth: '1px',
  borderColor: 'w2k.border.default',
  display: 'grid',
  gap: 'w2k.20',
  px: 'w2k.48',
  py: 'w2k.20',
  '@media (max-width: 600px)': { px: 'w2k.16' },
})
const muted = css({ bg: 'w2k.surface.muted' })
const subtle = css({ bg: 'w2k.surface.subtle' })
const sectionHeading = css({
  alignItems: 'center',
  display: 'flex',
  justifyContent: 'space-between',
  gap: 'w2k.16',
  flexWrap: 'wrap',
})
const headingLabel = css({
  alignItems: 'baseline',
  display: 'flex',
  gap: 'w2k.20',
  '& h2': {
    color: 'w2k.text.heading',
    margin: '0',
    textStyle: 'w2k.heading.section',
  },
  '& span': { color: 'w2k.text.secondary', textStyle: 'w2k.meta' },
})
const articleGrid = css({
  display: 'grid',
  gap: 'w2k.16',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))',
})
const queueItem = css({
  bg: 'w2k.surface.default',
  borderColor: 'w2k.border.default',
  borderRadius: 'w2k.sm',
  borderWidth: '1px',
  display: 'grid',
  gap: '4px',
  minWidth: '0',
  padding: 'w2k.16',
})
const queueTitle = css({
  color: 'w2k.text.primary',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  textStyle: 'w2k.tight.card-title',
})
const queueDate = css({
  color: 'w2k.text.secondary',
  textStyle: 'w2k.tight.caption',
})
const queueUrl = css({
  color: 'w2k.text.link',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  textStyle: 'w2k.tight.body',
})
const batchCard = css({
  bg: 'w2k.surface.default',
  borderColor: 'w2k.border.default',
  borderRadius: 'w2k.sm',
  borderWidth: '1px',
  display: 'grid',
  gap: 'w2k.16',
  padding: 'w2k.16',
})
const batchHeader = css({
  alignItems: 'center',
  display: 'flex',
  justifyContent: 'space-between',
  gap: 'w2k.16',
  '& h3': {
    color: 'w2k.text.primary',
    margin: '0',
    textStyle: 'w2k.tight.card-title',
  },
})
const batchActions = css({
  alignItems: 'center',
  display: 'flex',
  gap: 'w2k.16',
})
const iconButton = css({
  color: 'w2k.icon.secondary',
  cursor: 'pointer',
  display: 'inline-flex',
  _focusVisible: {
    outline: '2px solid',
    outlineColor: 'w2k.button.focus.ring',
  },
})
const badge = css({
  borderRadius: 'w2k.pill',
  display: 'inline-block',
  px: 'w2k.8',
  py: '2px',
  textStyle: 'w2k.status',
  whiteSpace: 'nowrap',
})
const badgeSent = css({
  bg: 'w2k.status.success.bg',
  color: 'w2k.status.success.text',
})
const badgeFailed = css({
  bg: 'w2k.status.error.bg',
  color: 'w2k.status.error.text',
})
const badgeBatch = css({ bg: 'w2k.surface.accent', color: 'w2k.text.primary' })
const historyCard = css({
  bg: 'w2k.surface.subtle',
  borderColor: 'w2k.border.default',
  borderRadius: 'w2k.md',
  borderWidth: '1px',
  padding: 'w2k.8',
})
const historyTrigger = css({
  alignItems: 'center',
  color: 'w2k.action.primary',
  cursor: 'pointer',
  display: 'grid',
  gap: 'w2k.8',
  gridTemplateColumns: '208px minmax(0, 1fr) auto auto',
  textAlign: 'left',
  width: '100%',
  _focusVisible: {
    outline: '2px solid',
    outlineColor: 'w2k.button.focus.ring',
  },
  '@media (max-width: 600px)': {
    gridTemplateColumns: 'minmax(0, 1fr) auto auto',
    '& > span:first-child': { gridColumn: '1 / -1' },
  },
})
const historyDate = css({
  color: 'w2k.text.secondary',
  textStyle: 'w2k.body.small',
})
const historyTitle = css({
  alignItems: 'center',
  color: 'w2k.text.primary',
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'w2k.20',
  textStyle: 'w2k.navigation',
})
const chevronOpen = css({ transform: 'rotate(180deg)' })
const historyDetails = css({
  bg: 'w2k.surface.muted',
  borderRadius: 'w2k.md',
  marginTop: 'w2k.16',
  padding: 'w2k.8',
  '&[hidden]': { display: 'none' },
})
const historyDetailRow = css({
  alignItems: 'baseline',
  color: 'w2k.text.primary',
  display: 'flex',
  gap: 'w2k.20',
  justifyContent: 'space-between',
  textStyle: 'w2k.body.small',
  '& a': { color: 'w2k.action.primary', overflowWrap: 'anywhere' },
  '@media (max-width: 600px)': {
    alignItems: 'start',
    flexDirection: 'column',
    gap: '4px',
    paddingBottom: 'w2k.8',
  },
})
const historyAdded = css({ color: 'w2k.text.secondary', whiteSpace: 'nowrap' })
const snackbar = css({
  bg: 'w2k.surface.brand',
  borderRadius: 'w2k.md',
  boxShadow: 'lg',
  color: 'w2k.text.inverse',
  padding: 'w2k.20',
  textStyle: 'w2k.progress',
  width: 'fit-content',
})
