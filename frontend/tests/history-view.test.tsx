import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { HistoryView } from '../src/features/history/HistoryView'

describe('History view', () => {
  it('shows a placeholder until the bundle count is known', async () => {
    let resolveHistory!: (response: Response) => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => {
      resolveHistory = resolve
    })))

    render(<HistoryView refreshKey={0} />)
    expect(screen.getByRole('status', { name: 'Loading sent bundle count' })).toBeInTheDocument()
    expect(screen.queryByText('0 sent bundles')).not.toBeInTheDocument()

    resolveHistory(Response.json({ bundles: [] }))
    expect(await screen.findByText('0 sent bundles')).toBeInTheDocument()
    expect(screen.queryByRole('status', { name: 'Loading sent bundle count' })).not.toBeInTheDocument()
  })

  it('shows the resolved title alongside the sent time and count', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/api/send-status')) return Response.json({ status: 'idle' })
      if (url.endsWith('/api/queue')) {
        return Response.json({ article_count: 0, draft_bundles: [], ungrouped_articles: [] })
      }
      return Response.json({ bundles: [{
        bundle_id: '20260901T090000000000Z',
        sent_at: '2026-09-01T09:00:00Z',
        title: 'Morning reads',
        article_count: 1,
        articles: [{
          identifier: 'a',
          title: 'Alpha',
          language: 'en',
          source_url: 'https://example.com/a',
          source_host: 'example.com',
          captured_at: '2026-09-01T08:30:00Z'
        }]
      }] })
    }))

    render(<App />)
    await userEvent.click(screen.getByRole('link', { name: /history/i }))
    expect(await screen.findByText('Morning reads')).toBeInTheDocument()
    expect(screen.getByText('1 sent bundle')).toBeInTheDocument()
    const bundle = await screen.findByRole('button', { name: /1/i })
    await userEvent.click(bundle)
    expect(await screen.findByText('example.com')).toBeInTheDocument()
    expect(screen.getByText('Alpha')).toBeInTheDocument()
  })
})
