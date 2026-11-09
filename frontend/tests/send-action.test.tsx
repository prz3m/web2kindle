import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from '../src/App'

const alpha = {
  identifier: 'a',
  title: 'Alpha',
  language: 'en',
  source_url: 'https://example.com/a',
  source_host: 'example.com',
  captured_at: '2026-09-01T08:30:00Z'
}

function stubFetch(sendResponse: () => Response) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.endsWith('/api/send-status')) return Response.json({ status: 'idle' })
    if (url.endsWith('/api/queue')) {
      return Response.json({ article_count: 1, draft_bundles: [], ungrouped_articles: [], to_send_articles: [], delivery_articles: [{ ...alpha, send_error: 'Previous delivery failed' }] })
    }
    if (url.endsWith('/api/send') && init?.method === 'POST') return sendResponse()
    return Response.json({ bundles: [] })
  })
}

describe('Send action', () => {
  it('retries a queued article and refreshes after success', async () => {
    const fetchMock = stubFetch(() =>
      Response.json({ status: 'queued', article_count: 1, bundle_id: null, sent_at: null, title: null })
    )
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)
    await screen.findByText('Alpha')
    await userEvent.click(screen.getByRole('button', { name: 'Retry Alpha' }))
    expect(await screen.findByText('Queued for individual delivery.')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/send',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ article_id: 'a' }) })
    )
  })

  it('shows a retryable missing-content message instead of a lock conflict', async () => {
    vi.stubGlobal('fetch', stubFetch(() =>
      Response.json({
        code: 'article_content_missing',
        detail: 'Article content is missing or unreadable: a'
      }, { status: 409 })
    ))

    render(<App />)
    await screen.findByText('Alpha')
    const sendButton = screen.getByRole('button', { name: 'Retry Alpha' })
    await userEvent.click(sendButton)

    expect(await screen.findByText('Article content is missing or unreadable: a')).toBeInTheDocument()
    expect(sendButton).toBeEnabled()
  })

  it('allows staging a failed article for retry while a send is in progress', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/api/send-status')) return Response.json({ status: 'sending' })
      if (url.endsWith('/api/queue')) {
        return Response.json({ article_count: 1, draft_bundles: [], ungrouped_articles: [], to_send_articles: [], delivery_articles: [{ ...alpha, send_error: 'Previous delivery failed' }] })
      }
      return Response.json({ bundles: [] })
    }))

    render(<App />)
    await screen.findByText('Alpha')
    expect(screen.getByRole('button', { name: 'Retry Alpha' })).toBeEnabled()
  })
})

it('lets queued articles be dragged without Cancel or move controls', async () => {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).endsWith('/api/send-status')) return Response.json({ status: 'idle' })
    return Response.json({
      article_count: 1, draft_bundles: [], ungrouped_articles: [],
      to_send_articles: [{ ...alpha, queued_for_send_at: alpha.captured_at }]
    })
  }))
  render(<App />)
  expect(await screen.findByRole('button', { name: 'Move Alpha' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Cancel Alpha' })).not.toBeInTheDocument()
  expect(screen.queryByRole('combobox', { name: 'Move Alpha to' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Queue Alpha' })).not.toBeInTheDocument()
})

it('shows a persisted delivery error with an explicit retry action', async () => {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith('/api/send-status')) return Response.json({ status: 'idle' })
    if (url.endsWith('/api/queue')) return Response.json({
      article_count: 1, draft_bundles: [], ungrouped_articles: [],
      to_send_articles: [], delivery_articles: [{ ...alpha, send_error: 'Check Gmail before retrying.' }]
    })
    if (url.endsWith('/api/send')) return Response.json({ status: 'queued', article_count: 1, bundle_id: null, sent_at: null, title: null })
    return Response.json({ bundles: [] })
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)
  expect(await screen.findByText('Check Gmail before retrying.')).toBeInTheDocument()
  expect(within(screen.getByRole('complementary', { name: 'To send', exact: true })).queryByText('Alpha')).not.toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: 'Delivery status' })).getByText('Alpha')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Retry Alpha' }))
  expect(fetchMock).toHaveBeenCalledWith('/api/send', expect.objectContaining({ body: JSON.stringify({ article_id: 'a' }) }))
})

it('starts individual delivery only when Send articles is clicked', async () => {
  let started = false
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith('/api/send-status')) return Response.json({ status: 'idle', pending_individual_sends: 0, next_send_at: '2099-01-01T10:00:00Z' })
    if (url.endsWith('/api/queue')) return Response.json({
      article_count: 1, draft_bundles: [], ungrouped_articles: [],
      to_send_articles: started ? [] : [{ ...alpha, queued_for_send_at: '2026-11-09T10:00:00Z' }]
    })
    if (url.endsWith('/api/send-individuals')) {
      started = true
      return Response.json({ status: 'started', article_count: 1, bundle_id: null, sent_at: null, title: null })
    }
    return Response.json({ bundles: [] })
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)
  await screen.findByText('Alpha')
  expect(screen.queryByText(/Waiting between emails|Next email/)).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Send articles' })).toBeEnabled()
  expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/api/send-individuals'))).toBe(false)
  await userEvent.click(screen.getByRole('button', { name: 'Send articles' }))
  expect(fetchMock).toHaveBeenCalledWith('/api/send-individuals', expect.objectContaining({ method: 'POST' }))
  expect(await screen.findByText('Sending articles individually.')).toBeInTheDocument()
  expect(screen.getByText('Sending articles individually.').closest('[role]')).toHaveAttribute('role', 'status')
  expect(within(screen.getByRole('complementary', { name: 'To send', exact: true })).queryByText('Alpha')).not.toBeInTheDocument()
})

it('shows persisted sending progress after reloading the page', async () => {
  let pending = 2
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith('/api/send-status')) return Response.json({
      status: 'idle', pending_individual_sends: pending, next_send_at: '2099-01-01T10:00:00Z'
    })
    if (url.endsWith('/api/queue')) return Response.json({
      article_count: 2, draft_bundles: [], ungrouped_articles: [], to_send_articles: []
    })
    return Response.json({ bundles: [] })
  }))
  render(<App />)
  const progress = await screen.findByText('Sending articles individually. 2 remaining.')
  expect(progress.closest('[role]')).toHaveAttribute('role', 'status')
  expect(screen.queryByText(/Waiting between emails/)).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Send articles' })).toBeDisabled()
  pending = 0
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  expect(await screen.findByText('Individual delivery finished. Check History and any delivery errors below.')).toBeInTheDocument()
  expect(screen.queryByText(/remaining\./)).not.toBeInTheDocument()
})

it('empties staging immediately and restores articles if starting delivery fails', async () => {
  let finishRequest!: (response: Response) => void
  const response = new Promise<Response>((resolve) => { finishRequest = resolve })
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith('/api/send-status')) return Response.json({ status: 'idle' })
    if (url.endsWith('/api/queue')) return Response.json({
      article_count: 1, draft_bundles: [], ungrouped_articles: [],
      to_send_articles: [{ ...alpha, queued_for_send_at: alpha.captured_at }]
    })
    if (url.endsWith('/api/send-individuals')) return response
    return Response.json({ bundles: [] })
  }))
  render(<App />)
  await screen.findByText('Alpha')
  await userEvent.click(screen.getByRole('button', { name: 'Send articles' }))
  expect(screen.queryByText('Alpha')).not.toBeInTheDocument()
  await act(async () => finishRequest(Response.json({ code: 'send_failed', detail: 'Could not start delivery.' }, { status: 500 })))
  expect(await screen.findByText('Alpha')).toBeInTheDocument()
  expect(screen.getByRole('alert')).toHaveTextContent('Could not start delivery.')
})

it('does not restore staging from a stale queue response after delivery starts', async () => {
  let finishOldRequest!: (response: Response) => void
  const oldResponse = new Promise<Response>((resolve) => { finishOldRequest = resolve })
  let reads = 0
  const staged = { article_count: 1, draft_bundles: [], ungrouped_articles: [],
    to_send_articles: [{ ...alpha, queued_for_send_at: alpha.captured_at }], delivery_articles: [] }
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith('/api/send-status')) return Response.json({ status: 'idle' })
    if (url.endsWith('/api/queue')) {
      reads++
      if (reads === 1) return Response.json(staged)
      if (reads === 2) return oldResponse
      return Response.json({ ...staged, to_send_articles: [], delivery_articles: [alpha] })
    }
    if (url.endsWith('/api/send-individuals')) return Response.json({ status: 'started', article_count: 1 })
    return Response.json({ bundles: [] })
  }))
  render(<App />)
  await screen.findByText('Alpha')
  await userEvent.click(screen.getByRole('button', { name: 'Refresh queue' }))
  await userEvent.click(screen.getByRole('button', { name: 'Send articles' }))
  const delivery = await screen.findByRole('region', { name: 'Delivery status' })
  expect(within(delivery).getByText('Alpha')).toBeInTheDocument()
  await act(async () => finishOldRequest(Response.json(staged)))
  expect(within(screen.getByRole('complementary', { name: 'To send', exact: true })).queryByText('Alpha')).not.toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: 'Delivery status' })).getByText('Alpha')).toBeInTheDocument()
})

it('allows staging and submitting more articles while another delivery is running', async () => {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith('/api/send-status')) return Response.json({
      status: 'sending', pending_individual_sends: 1, next_send_at: '2099-01-01T10:00:00Z'
    })
    if (url.endsWith('/api/queue')) return Response.json({
      article_count: 3, draft_bundles: [],
      ungrouped_articles: [{ ...alpha, identifier: 'b', title: 'Beta' }],
      to_send_articles: [{ ...alpha, queued_for_send_at: alpha.captured_at }],
      delivery_articles: [{ ...alpha, identifier: 'c', title: 'Gamma', sending_at: alpha.captured_at }]
    })
    if (url.endsWith('/api/send-individuals')) return Response.json({ status: 'started', article_count: 1 })
    return Response.json({ bundles: [] })
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)
  await screen.findByText('Gamma')
  expect(screen.getByRole('button', { name: 'Move Beta' })).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Move Alpha' })).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Send articles' })).toBeEnabled()
  await userEvent.click(screen.getByRole('button', { name: 'Send articles' }))
  expect(fetchMock).toHaveBeenCalledWith('/api/send-individuals', expect.objectContaining({ method: 'POST' }))
})
