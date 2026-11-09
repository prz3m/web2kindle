import { BookOpenText, Clock, Inbox } from 'lucide-react'
import { useState } from 'react'
import { css } from 'styled-system/css'
import { Link, Route, Switch, useLocation } from 'wouter'
import { QueueView } from './features/queue/QueueView'
import { HistoryView } from './features/history/HistoryView'

export default function App() {
  const [location] = useLocation()
  const [historyRefresh, setHistoryRefresh] = useState(0)

  return (
    <div className={appShell}>
      <header className={masthead}>
        <div className={mastheadInner}>
          <Link className={brand} href="/">
            <span className={brandMark} aria-hidden>
              <BookOpenText size={18} strokeWidth={2.25} />
            </span>
            <span>web2kindle</span>
          </Link>
          <nav className={navList} aria-label="Queue views">
            <Link
              className={mastheadLink}
              href="/"
              aria-current={location === '/' ? 'page' : undefined}
            >
              <Inbox size={16} aria-hidden /> Queue
            </Link>
            <Link
              className={mastheadLink}
              href="/history"
              aria-current={location === '/history' ? 'page' : undefined}
            >
              <Clock size={16} aria-hidden /> History
            </Link>
          </nav>
        </div>
      </header>
      <main className={content}>
        <Switch>
          <Route path="/">
            <QueueView onSent={() => setHistoryRefresh((value) => value + 1)} />
          </Route>
          <Route path="/history">
            <HistoryView refreshKey={historyRefresh} />
          </Route>
          <Route><h1>Page not found</h1></Route>
        </Switch>
      </main>
    </div>
  )
}

const masthead = css({
  bg: 'gray.12',
  backgroundImage:
    'radial-gradient(circle at 24% -80%, token(colors.blue.9) 0, transparent 34%), linear-gradient(110deg, token(colors.gray.12) 0%, #101a2f 100%)',
  borderBottomColor: 'blue.a5',
  borderBottomWidth: '1px',
  color: 'gray.1',
  px: 'clamp(16px, 5vw, 56px)',
  py: '16px',
  width: 'full',
})

const appShell = css({
  bg: 'gray.1',
  backgroundImage:
    'radial-gradient(circle at 50% 0, token(colors.blue.a2) 0, transparent 34rem)',
  gap: '0',
  minHeight: '100vh',
  width: 'full',
})

const content = css({
  marginInline: 'auto',
  maxWidth: '1440px',
  padding: '24px clamp(16px, 5vw, 56px) 48px',
  width: 'full',
})

const mastheadInner = css({
  alignItems: 'center',
  display: 'flex',
  gap: '10',
  marginInline: 'auto',
  maxWidth: '1440px',
  '@media (max-width: 680px)': {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: '4',
  },
})

const brand = css({
  alignItems: 'center',
  color: 'inherit',
  display: 'inline-flex',
  fontSize: 'lg',
  fontWeight: 'bold',
  gap: '2.5',
  letterSpacing: '-0.025em',
  _focusVisible: {
    focusVisibleRing: 'outside',
  },
})

const brandMark = css({
  alignItems: 'center',
  bg: 'blue.9',
  borderRadius: 'l3',
  color: 'white',
  display: 'inline-flex',
  h: '9',
  justifyContent: 'center',
  rotate: '-3deg',
  w: '9',
})

const navList = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '7',
  marginLeft: 'auto',
})

const mastheadLink = css({
  alignItems: 'center',
  borderBottomColor: 'white.a4',
  borderBottomWidth: '2px',
  borderRadius: 'l1',
  display: 'inline-flex',
  fontWeight: 'semibold',
  gap: '2',
  h: '9',
  textStyle: 'sm',
  color: 'gray.8',
  transitionDuration: 'fast',
  transitionProperty: 'color, border-color',
  _hover: {
    borderBottomColor: 'white.a8',
    color: 'white',
  },
  _focusVisible: {
    focusVisibleRing: 'outside',
  },
  '&[aria-current="page"]': {
    borderBottomColor: 'blue.8',
    color: 'white',
    '& svg': {
      color: 'blue.8',
    },
  },
})
