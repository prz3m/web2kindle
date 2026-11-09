import { Alert } from '../../components/ui'
import { css } from 'styled-system/css'

type QueueFeedbackProps = {
  loading: boolean
  queueError?: string
  stale: boolean
  actionError?: string
  sendMessage?: string
  sendMessageStatus?: 'info' | 'success' | 'error'
}

export function QueueFeedback({
  loading,
  queueError,
  stale,
  actionError,
  sendMessage,
  sendMessageStatus = 'info'
}: QueueFeedbackProps) {
  return (
    <div className={feedbackStack}>
      {loading ? <Alert>Loading queue…</Alert> : null}
      {queueError ? (
        <Alert status="error">
          {stale ? 'Connection issue. Showing the last loaded queue.' : queueError}
        </Alert>
      ) : null}
      {actionError ? <Alert status="error">{actionError}</Alert> : null}
      {sendMessage ? (
        <Alert status={sendMessageStatus}>
          {sendMessage}
        </Alert>
      ) : null}
    </div>
  )
}

const feedbackStack = css({
  display: 'grid',
  gap: '2',
  mb: '3'
})
