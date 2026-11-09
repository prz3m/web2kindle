import { Clock3, RefreshCw } from 'lucide-react'
import { useEffect } from 'react'
import { css } from 'styled-system/css'
import { Alert, Button } from '../../components/ui'
import { meta, panelHeader, panelHeading, panelIcon, panelTitle, stack } from '../../components/ui/layout'
import { BundleGroup } from './BundleGroup'
import { useHistory } from './useHistory'
import { formatCount } from '../queue/formatCount'

export function HistoryView({ refreshKey }: { refreshKey: number }) {
  const history = useHistory()

  return (
    <section>
      <div className={panelHeader}>
        <div className={panelHeading}>
          <span className={panelIcon} aria-hidden><Clock3 size={19} /></span>
          <div>
            <h1 className={panelTitle}>Sent history</h1>
            {history.loading ? (
              <div className={countSkeleton} role="status" aria-label="Loading sent bundle count" />
            ) : history.data ? (
              <div className={meta}>{formatCount(history.data.bundles.length, 'sent bundle')}</div>
            ) : null}
          </div>
        </div>
        <Button onClick={() => void history.reload()} aria-label="Retry loading history">
          <RefreshCw size={16} aria-hidden /> Retry
        </Button>
      </div>
      <HistoryReloader refreshKey={refreshKey} reload={history.reload} />
      <div className={stack}>
        {history.loading ? <Alert>Loading history...</Alert> : null}
        {history.error ? <Alert>{history.error}</Alert> : null}
        {!history.loading && !history.error && (history.data?.bundles.length ?? 0) === 0 ? <Alert>No sent bundles yet.</Alert> : null}
        {history.data?.bundles.map((bundle) => <BundleGroup key={bundle.bundle_id} bundle={bundle} />)}
      </div>
    </section>
  )
}

const countSkeleton = css({
  bg: 'gray.4',
  borderRadius: 'l1',
  height: '1em',
  width: '7rem',
  my: '1',
})

function HistoryReloader({ refreshKey, reload }: { refreshKey: number; reload: () => Promise<void> }) {
  useEffect(() => {
    if (refreshKey > 0) void reload()
  }, [refreshKey, reload])
  return null
}
