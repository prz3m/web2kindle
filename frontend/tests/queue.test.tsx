import { render } from './render'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import App from '../src/App'

const article = {
  identifier: 'a',
  title: 'Alpha',
  language: 'en',
  source_url: 'https://example.com/a',
  source_host: 'example.com',
  captured_at: '2026-09-01T08:30:00Z',
}
const empty = {
  article_count: 0,
  ungrouped_articles: [],
  to_send_articles: [],
  delivery_articles: [],
  draft_bundles: [],
}

it('shows the empty queue sections', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) =>
      Response.json(
        String(input).endsWith('send-status') ? { status: 'idle' } : empty,
      ),
    ),
  )
  render(<App />)
  expect(await screen.findByText('No recent articles yet.')).toBeInTheDocument()
  expect(screen.getByText('No articles queued.')).toBeInTheDocument()
  expect(screen.getByText('No bundles created yet.')).toBeInTheDocument()
})

it('moves all recent articles and deletes an article through their APIs', async () => {
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('send-status'))
        return Response.json({ status: 'idle' })
      if (init?.method) return Response.json({ status: 'ok' })
      return Response.json({
        ...empty,
        article_count: 1,
        ungrouped_articles: [article],
      })
    },
  )
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)
  const recent = await screen.findByRole('region', { name: 'Recent articles' })
  await userEvent.click(
    await within(recent).findByRole('button', { name: 'Move all to queue' }),
  )
  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/articles/grouping',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ article_ids: ['a'], destination: 'to_send' }),
      }),
    ),
  )
  await userEvent.click(
    await within(recent).findByRole('button', { name: 'Remove Alpha' }),
  )
  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/articles/a',
      expect.objectContaining({ method: 'DELETE' }),
    ),
  )
})

it('shows deletion failures and keeps the article available for retry', async () => {
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('send-status'))
        return Response.json({ status: 'idle' })
      if (init?.method === 'DELETE')
        return Response.json(
          {
            code: 'article_content_missing',
            detail: 'Could not remove article content',
          },
          { status: 409 },
        )
      return Response.json({
        ...empty,
        article_count: 1,
        ungrouped_articles: [article],
      })
    },
  )
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)
  const remove = await screen.findByRole('button', { name: 'Remove Alpha' })
  await userEvent.click(remove)
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not remove article content',
  )
  expect(
    screen.getByRole('button', { name: 'Move Alpha', exact: true }),
  ).toBeInTheDocument()
  expect(remove).toBeEnabled()
})

it('supports scoped multi-selection and keeps the group selected when its move fails', async () => {
  const second = {
    ...article,
    identifier: 'b',
    title: 'Beta',
    captured_at: '2026-09-02T08:30:00Z',
  }
  const queued = { ...article, identifier: 'c', title: 'Gamma' }
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('send-status'))
        return Response.json({ status: 'idle' })
      if (init?.method === 'PATCH')
        return Response.json(
          { code: 'stale_ordering', detail: 'Please retry the move' },
          { status: 409 },
        )
      return Response.json({
        ...empty,
        article_count: 3,
        ungrouped_articles: [article, second],
        to_send_articles: [queued],
      })
    },
  )
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)
  const user = userEvent.setup()
  const alpha = await screen.findByRole('button', {
    name: 'Move Alpha',
    exact: true,
  })
  const beta = screen.getByRole('button', { name: 'Move Beta', exact: true })
  await user.click(alpha)
  expect(alpha).toHaveAttribute(
    'aria-description',
    expect.stringMatching(/^Not selected\./),
  )
  fireEvent.click(alpha, { ctrlKey: true })
  fireEvent.click(beta, { ctrlKey: true })
  const selectedButton = (name: string) =>
    screen.getByRole('button', { name: `Move ${name}`, exact: true })
  expect(selectedButton('Alpha')).toHaveAttribute(
    'aria-description',
    expect.stringMatching(/^Selected\./),
  )
  expect(selectedButton('Beta')).toHaveAttribute(
    'aria-description',
    expect.stringMatching(/^Selected\./),
  )
  await user.click(beta)
  expect(beta).toHaveAttribute(
    'aria-description',
    expect.stringMatching(/^Selected\./),
  )
  const controls = screen.getAllByRole('combobox', {
    name: 'Move 2 selected articles to',
  })
  await user.selectOptions(controls[0], 'to-send')
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Please retry the move',
  )
  expect(selectedButton('Alpha')).toHaveAttribute(
    'aria-description',
    expect.stringMatching(/^Selected\./),
  )
  expect(selectedButton('Beta')).toHaveAttribute(
    'aria-description',
    expect.stringMatching(/^Selected\./),
  )
  const moves = fetchMock.mock.calls.filter(
    ([, init]) => init?.method === 'PATCH',
  )
  expect(moves).toHaveLength(1)
  expect(JSON.parse(moves[0][1]!.body as string)).toEqual({
    article_ids: ['b', 'a'],
    destination: 'to_send',
  })

  const gamma = screen.getByRole('button', { name: 'Move Gamma', exact: true })
  gamma.focus()
  await user.keyboard('{Meta>}{Enter}{/Meta}')
  expect(gamma).toHaveAttribute(
    'aria-description',
    expect.stringMatching(/^Selected\./),
  )
  expect(selectedButton('Alpha')).toHaveAttribute(
    'aria-description',
    expect.stringMatching(/^Not selected\./),
  )
  expect(selectedButton('Beta')).toHaveAttribute(
    'aria-description',
    expect.stringMatching(/^Not selected\./),
  )
})
