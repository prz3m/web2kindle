import { useState } from 'react'
import { css } from 'styled-system/css'
import { Route, Switch, useLocation } from 'wouter'
import { Navbar } from './components/Navbar'
import { DesignFooter } from './components/penpot'
import { QueueView } from './features/queue/QueueView'
import { HistoryView } from './features/history/HistoryView'

export default function App() {
  const [historyRefresh, setHistoryRefresh] = useState(0)
  const [location] = useLocation()

  return (
    <div className={appShell}>
      <Navbar />
      <main className={location === '/' ? queueContent : content}>
        <Switch>
          <Route path="/">
            <QueueView onSent={() => setHistoryRefresh((value) => value + 1)} />
          </Route>
          <Route path="/history">
            <HistoryView refreshKey={historyRefresh} />
          </Route>
          <Route>
            <h1>Page not found</h1>
          </Route>
        </Switch>
      </main>
      <DesignFooter />
    </div>
  )
}

const appShell = css({
  bg: 'w2k.surface.muted',
  display: 'flex',
  flexDirection: 'column',
  gap: '0',
  minHeight: '100vh',
  width: 'full',
})

const content = css({
  flex: '1',
  marginInline: 'auto',
  maxWidth: 'calc(1440px + 2 * clamp(16px, 4vw, 48px))',
  padding: '24px clamp(16px, 4vw, 48px) 48px',
  width: 'full',
})

const queueContent = css({
  flex: '1',
  width: 'full',
})
