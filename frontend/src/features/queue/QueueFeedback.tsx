import { css } from 'styled-system/css'
import { DesignButton, Snackbar } from '../../components/penpot'

type QueueFeedbackProps = {
  loading: boolean
  queueError?: string
  stale: boolean
  actionError?: string
  sendMessage?: string
  sendMessageStatus?: 'info' | 'success' | 'error'
  onRetry: () => void
  retryDisabled: boolean
}

export function QueueFeedback({
  loading,
  queueError,
  stale,
  actionError,
  sendMessage,
  sendMessageStatus,
  onRetry,
  retryDisabled,
}: QueueFeedbackProps) {
  const error =
    actionError ?? (sendMessageStatus === 'error' ? sendMessage : undefined)
  return (
    <>
      {loading ? (
        <div className={notice} role="status">
          Loading queue…
        </div>
      ) : null}
      {queueError ? (
        <div className={notice} role="alert">
          <span>
            {stale
              ? 'Connection issue. Showing the last loaded queue.'
              : queueError}
          </span>
          <DesignButton onClick={onRetry} disabled={retryDisabled}>
            Retry loading queue
          </DesignButton>
        </div>
      ) : null}
      {error ? (
        <div className={errorNotice} role="alert">
          {error}
        </div>
      ) : null}
      {sendMessage && sendMessageStatus !== 'error' ? (
        <div className={toast}>
          <Snackbar>{sendMessage}</Snackbar>
        </div>
      ) : null}
    </>
  )
}

const notice = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'w2k.16',
  px: 'w2k.48',
  py: 'w2k.16',
  color: 'w2k.text.secondary',
  textStyle: 'w2k.body.small',
})
const errorNotice = css({
  px: 'w2k.48',
  py: 'w2k.16',
  color: 'w2k.status.error.text',
  bg: 'w2k.status.error.bg',
  textStyle: 'w2k.body.small',
})
const toast = css({
  position: 'fixed',
  bottom: '24px',
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: 'toast',
})
