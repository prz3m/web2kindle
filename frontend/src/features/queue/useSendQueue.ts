import { useState } from 'react'
import { apiClient } from '../../api/client'
import { ApiError, type SendRequest, type SendResult } from '../../api/types'

export function useSendQueue(onSent: (result: SendResult) => void) {
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState<string>()
  const [messageStatus, setMessageStatus] = useState<
    'info' | 'success' | 'error'
  >('info')
  const [lastResult, setLastResult] = useState<SendResult>()

  async function send(target?: SendRequest) {
    setSending(true)
    setMessage(undefined)
    try {
      const result = await (target
        ? apiClient.send(target)
        : apiClient.sendIndividuals())
      setLastResult(result)
      setMessageStatus(result.status === 'sent' ? 'success' : 'info')
      setMessage(
        result.status === 'started'
          ? 'Sending articles individually.'
          : result.status === 'queued'
            ? 'Queued for individual delivery.'
            : result.status === 'empty'
              ? 'Nothing to send.'
              : 'Sent to Kindle.',
      )
      if (result.status !== 'empty') onSent(result)
    } catch (error) {
      setMessageStatus('error')
      if (
        error instanceof ApiError &&
        error.problem?.code === 'send_in_progress'
      ) {
        setMessage('A send is already running.')
      } else {
        setMessage(error instanceof Error ? error.message : 'Send failed.')
      }
    } finally {
      setSending(false)
    }
  }

  return { send, sending, message, messageStatus, lastResult }
}
