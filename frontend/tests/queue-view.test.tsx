import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import type { DraftBundleSummary, QueueResponse } from '../src/api/types'
import {
  moveArticleInQueue,
  persistArticleMove
} from '../src/features/queue/QueueView'

const alpha = {
  identifier: 'a',
  title: 'Alpha',
  language: 'en',
  source_url: 'https://blog.example.com/a',
  source_host: 'blog.example.com',
  captured_at: '2026-09-01T08:30:00Z'
}

const beta = {
  identifier: 'b',
  title: 'Beta',
  language: 'en',
  source_url: 'about:blank',
  source_host: null,
  captured_at: '2026-09-01T08:31:00Z'
}

const gamma = {
  identifier: 'c',
  title: 'Gamma',
  language: 'en',
  source_url: 'https://news.example.com/c',
  source_host: 'news.example.com',
  captured_at: '2026-09-01T08:32:00Z'
}

function bundle(
  bundleId: string,
  title: string | null,
  articles: DraftBundleSummary['articles']
): DraftBundleSummary {
  return {
    bundle_id: bundleId,
    title,
    created_at: '2026-09-01T07:00:00Z',
    article_count: articles.length,
    articles
  }
}

const queuePayload = (overrides: Partial<QueueResponse> = {}): QueueResponse => ({
  article_count: 2,
  to_send_articles: [],
  draft_bundles: [],
  ungrouped_articles: [alpha, beta],
  ...overrides
})

function stubQueue(data: QueueResponse, createdBundle = bundle('new-bundle', null, [])) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.endsWith('/api/send-status')) return Response.json({ status: 'idle' })
    if (url.endsWith('/api/queue')) return Response.json(data)
    if (url.endsWith('/api/history')) return Response.json({ bundles: [] })
    if (url.endsWith('/api/draft-bundles') && init?.method === 'POST') {
      return Response.json(createdBundle)
    }
    if (url.includes('/api/draft-bundles/') && init?.method === 'PATCH') {
      const title = (JSON.parse(String(init.body)) as { title: string }).title
      return Response.json({ ...createdBundle, title })
    }
    if (url.includes('/api/draft-bundles/') && init?.method === 'DELETE') {
      return Response.json({ status: 'deleted' })
    }
    if (url.endsWith('/api/send') && init?.method === 'POST') {
      return Response.json({
        status: 'sent',
        article_count: 1,
        bundle_id: 'sent',
        sent_at: '2026-09-01T09:00:00Z',
        title: 'Sent'
      })
    }
    return Response.json({})
  })
}

describe('Queue view', () => {
  it('renders the source inbox beside saved bundle cards without selection controls', async () => {
    vi.stubGlobal('fetch', stubQueue(queuePayload({
      draft_bundles: [bundle('b1', 'Saved bundle', [{ ...alpha, identifier: 'in-bundle', title: 'Bundleed article' }])]
    })))

    render(<App />)

    const sourceInbox = await screen.findByRole('complementary', { name: 'Inbox' })
    const bundles = screen.getByRole('region', { name: 'Bundles' })
    expect(within(sourceInbox).getByText('Alpha')).toBeInTheDocument()
    expect(within(bundles).getByText('Saved bundle')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Move Alpha' })).toBeInTheDocument()
  })

  it('moves all Inbox articles to To send at once', async () => {
    const fetchMock = stubQueue(queuePayload({
      ungrouped_articles: [alpha, beta]
    }))
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    await userEvent.click(await screen.findByRole('button', { name: 'Move all to To send' }))

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/articles/grouping',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ article_ids: ['a', 'b'], destination: 'to_send' })
        })
      )
    )
  })

  it('polls for new Inbox items while the page is visible', async () => {
    vi.useFakeTimers()
    const payload = queuePayload({ ungrouped_articles: [alpha] })
    const fetchMock = stubQueue(payload)
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)
    expect(await screen.findByText('Alpha')).toBeInTheDocument()

    payload.ungrouped_articles = [gamma]
    await vi.advanceTimersByTimeAsync(3000)

    expect(await screen.findByText('Gamma')).toBeInTheDocument()
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/api/queue'))).toHaveLength(2)
    vi.useRealTimers()
  })

  it('creates an empty bundle first and focuses its title input', async () => {
    const created = bundle('new-bundle', null, [])
    const fetchMock = stubQueue(queuePayload(), created)
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)
    await screen.findByText('Inbox')
    await userEvent.click(screen.getByRole('button', { name: 'New bundle' }))

    const titleInput = await screen.findByRole('textbox', { name: 'Bundle title' })
    expect(titleInput).toHaveFocus()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/draft-bundles',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ article_ids: [] }) })
    )

    await userEvent.type(titleInput, 'Reading{Enter}')
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/draft-bundles/new-bundle',
        expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ title: 'Reading' }) })
      )
    )
  })

  it('removes a newly created empty bundle when naming is cancelled', async () => {
    const fetchMock = stubQueue(queuePayload())
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)
    await screen.findByText('Inbox')
    await userEvent.click(screen.getByRole('button', { name: 'New bundle' }))
    const titleInput = await screen.findByRole('textbox', { name: 'Bundle title' })
    await userEvent.type(titleInput, '{Escape}')

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/draft-bundles/new-bundle',
        expect.objectContaining({ method: 'DELETE' })
      )
    )
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Bundle title' })).not.toBeInTheDocument())
  })

  it('renames, deletes, and sends existing bundles', async () => {
    const saved = bundle('b1', 'Saved bundle', [alpha])
    const fetchMock = stubQueue(queuePayload({ draft_bundles: [saved] }), saved)
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)
    await screen.findByText('Saved bundle')
    await userEvent.dblClick(screen.getByRole('heading', { name: 'Saved bundle' }))
    const input = screen.getByRole('textbox', { name: 'Bundle title' })
    expect(input).toHaveFocus()
    expect(input).toHaveValue('Saved bundle')
    await userEvent.clear(input)
    await userEvent.type(input, 'Trip{Enter}')
    await waitFor(() => expect(screen.getByText('Trip')).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Send bundle Trip' }))
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/send',
        expect.objectContaining({ method: 'POST', body: JSON.stringify({ draft_bundle_id: 'b1' }) })
      )
    )
  })

  it('keeps the Rename button and Escape cancellation behavior', async () => {
    const saved = bundle('b1', 'Saved bundle', [alpha])
    vi.stubGlobal('fetch', stubQueue(queuePayload({ draft_bundles: [saved] }), saved))

    render(<App />)
    await screen.findByText('Saved bundle')
    await userEvent.click(screen.getByRole('button', { name: 'Rename' }))
    const input = screen.getByRole('textbox', { name: 'Bundle title' })
    await userEvent.clear(input)
    await userEvent.type(input, 'Changed{Escape}')

    expect(screen.getByRole('heading', { name: 'Saved bundle' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Bundle title' })).not.toBeInTheDocument()
  })

  it('pluralizes queue and bundle article counts', async () => {
    vi.stubGlobal('fetch', stubQueue(queuePayload({
      article_count: 1,
      draft_bundles: [bundle('b1', 'One', [alpha]), bundle('b2', 'Empty', [])],
      ungrouped_articles: []
    })))

    render(<App />)

    expect(await screen.findByText('1 article pending')).toBeInTheDocument()
    expect(screen.queryByText('2 saved destinations')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Queue Alpha' })).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Move Alpha to' })).not.toBeInTheDocument()
    expect(screen.getByText('1 article')).toBeInTheDocument()
    expect(screen.getByText('0 articles')).toBeInTheDocument()
    expect(screen.queryByText(/\(s\)/)).not.toBeInTheDocument()
  })

  it('deletes only server-confirmed empty bundles and reloads the queue', async () => {
    const emptyOne = bundle('empty-1', 'Empty one', [])
    const emptyTwo = bundle('empty-2', 'Empty two', [])
    const saved = bundle('saved', 'Saved', [alpha])
    let queue = queuePayload({
      article_count: 1,
      draft_bundles: [emptyOne, emptyTwo, saved],
      ungrouped_articles: []
    })
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/api/send-status')) return Response.json({ status: 'idle' })
      if (url.endsWith('/api/history')) return Response.json({ bundles: [] })
      if (url.endsWith('/api/queue')) return Response.json(queue)
      if (url.endsWith('/api/draft-bundles/empty') && init?.method === 'DELETE') {
        queue = { ...queue, draft_bundles: [emptyTwo, saved] }
        return Response.json({ deleted_bundle_ids: ['empty-1'] })
      }
      return Response.json({})
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)
    await screen.findByText('Empty one')
    await userEvent.click(screen.getByRole('button', { name: 'Delete empty bundles' }))

    await waitFor(() => expect(screen.queryByText('Empty one')).not.toBeInTheDocument())
    expect(screen.getByText('Empty two')).toBeInTheDocument()
    expect(screen.getByText('Saved')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/draft-bundles/empty',
      expect.objectContaining({ method: 'DELETE' })
    )
    expect(fetchMock.mock.calls.filter(([input]) => String(input).endsWith('/api/queue'))).toHaveLength(2)
  })

  it('keeps a bundle that becomes non-empty while cleanup is pending', async () => {
    const empty = bundle('empty', 'Empty', [])
    let queue = queuePayload({ article_count: 0, draft_bundles: [empty], ungrouped_articles: [] })
    let resolveCleanup!: (response: Response) => void
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/api/send-status')) return Response.json({ status: 'idle' })
      if (url.endsWith('/api/history')) return Response.json({ bundles: [] })
      if (url.endsWith('/api/queue')) return Response.json(queue)
      if (url.endsWith('/api/draft-bundles/empty') && init?.method === 'DELETE') {
        return new Promise<Response>((resolve) => { resolveCleanup = resolve })
      }
      return Response.json({})
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)
    const title = await screen.findByRole('heading', { name: 'Empty' })
    await userEvent.click(screen.getByRole('button', { name: 'Delete empty bundles' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'New bundle' })).toBeDisabled())
    await userEvent.dblClick(title)
    expect(screen.queryByRole('textbox', { name: 'Bundle title' })).not.toBeInTheDocument()

    queue = queuePayload({ article_count: 1, draft_bundles: [bundle('empty', 'Empty', [alpha])], ungrouped_articles: [] })
    resolveCleanup(Response.json({ deleted_bundle_ids: [] }))

    expect(await screen.findByText('1 article')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Empty' })).toBeInTheDocument()
    expect(fetchMock.mock.calls.filter(([input]) => String(input).endsWith('/api/queue'))).toHaveLength(2)
  })

  it('reloads and reports an error when empty-bundle cleanup fails', async () => {
    const empty = bundle('empty', 'Empty', [])
    const data = queuePayload({ draft_bundles: [empty] })
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/api/send-status')) return Response.json({ status: 'idle' })
      if (url.endsWith('/api/history')) return Response.json({ bundles: [] })
      if (url.endsWith('/api/queue')) return Response.json(data)
      if (url.endsWith('/api/draft-bundles/empty') && init?.method === 'DELETE') {
        return Response.json(
          { code: 'send_failed', detail: 'Cleanup failed' },
          { status: 500 }
        )
      }
      return Response.json({})
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)
    await screen.findByText('Empty')
    await userEvent.click(screen.getByRole('button', { name: 'Delete empty bundles' }))

    expect(await screen.findByText('Cleanup failed')).toBeInTheDocument()
    expect(screen.getByText('Empty')).toBeInTheDocument()
    expect(fetchMock.mock.calls.filter(([input]) => String(input).endsWith('/api/queue'))).toHaveLength(2)
  })
})

describe('article movement', () => {
  const data = queuePayload({
    article_count: 3,
    draft_bundles: [bundle('one', 'One', [beta]), bundle('two', 'Two', [gamma])],
    ungrouped_articles: [alpha]
  })

  it('moves one article to an exact bundle position and preserves empty bundles', () => {
    const intoBundle = moveArticleInQueue(data, 'a', 'one', 'b')
    expect(intoBundle?.position).toBe(0)
    expect(intoBundle?.data.ungrouped_articles).toEqual([])
    expect(intoBundle?.data.draft_bundles[0].articles.map((article) => article.identifier)).toEqual(['a', 'b'])

    const acrossBundles = moveArticleInQueue(data, 'b', 'two', 'c')
    expect(acrossBundles?.data.draft_bundles[0].articles).toEqual([])
    expect(acrossBundles?.data.draft_bundles[0].article_count).toBe(0)
    expect(acrossBundles?.data.draft_bundles[1].articles.map((article) => article.identifier)).toEqual(['b', 'c'])

    const withinBundle = moveArticleInQueue(acrossBundles!.data, 'c', 'two', 'b')
    expect(withinBundle?.position).toBe(0)
    expect(withinBundle?.data.draft_bundles[1].articles.map((article) => article.identifier)).toEqual(['c', 'b'])

    const toSource = moveArticleInQueue(data, 'b', null)
    expect(toSource?.data.draft_bundles[0].articles).toEqual([])
    expect(toSource?.data.ungrouped_articles.map((article) => article.identifier)).toEqual(['a', 'b'])
  })

  it('updates optimistically and restores the snapshot when persistence fails', async () => {
    const updates: QueueResponse[] = []
    const failure = new Error('Move failed')
    const persist = vi.fn().mockRejectedValue(failure)
    const reload = vi.fn()

    await expect(
      persistArticleMove(data, 'a', 'one', 'b', (next) => updates.push(next), persist, reload)
    ).rejects.toThrow('Move failed')

    expect(updates).toHaveLength(2)
    expect(updates[0]).not.toBe(data)
    expect(updates[1]).toBe(data)
    expect(persist).toHaveBeenCalledWith({
      article_ids: ['a'],
      draft_bundle_id: 'one',
      position: 0
    })
    expect(reload).not.toHaveBeenCalled()
  })

  it('keeps the optimistic state and reloads after persistence succeeds', async () => {
    const updates: QueueResponse[] = []
    const persist = vi.fn().mockResolvedValue({})
    const reload = vi.fn().mockResolvedValue(undefined)

    await expect(
      persistArticleMove(data, 'a', 'one', undefined, (next) => updates.push(next), persist, reload)
    ).resolves.toBe(true)

    expect(updates).toHaveLength(1)
    expect(updates[0].draft_bundles[0].articles.map((article) => article.identifier)).toEqual(['b', 'a'])
    expect(reload).toHaveBeenCalledOnce()
  })
})
