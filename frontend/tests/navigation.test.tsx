import { render } from './render'
import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { Router } from 'wouter'
import { memoryLocation } from 'wouter/memory-location'
import App from '../src/App'

it('opens History directly and keeps navigation and active links in sync with the route', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/api/history'))
        return Response.json({ bundles: [] })
      if (String(input).endsWith('/api/send-status'))
        return Response.json({ status: 'idle' })
      return Response.json({
        article_count: 0,
        draft_bundles: [],
        ungrouped_articles: [],
      })
    }),
  )
  const location = memoryLocation({ path: '/history', record: true })
  render(
    <Router hook={location.hook}>
      <App />
    </Router>,
  )
  const historyLink = screen.getByRole('link', {
    name: 'History',
    exact: true,
  })
  const queueLink = screen.getByRole('link', { name: 'Queue', exact: true })
  expect(await screen.findByText('No deliveries yet.')).toBeInTheDocument()
  expect(historyLink).toHaveAttribute('href', '/history')
  expect(historyLink).toHaveAttribute('aria-current', 'page')

  await userEvent.click(queueLink)
  expect(location.history).toEqual(['/history', '/'])
  expect(queueLink).toHaveAttribute('aria-current', 'page')
  expect(historyLink).not.toHaveAttribute('aria-current')
  expect(
    screen.queryByRole('heading', { name: 'History' }),
  ).not.toBeInTheDocument()

  await userEvent.click(historyLink)
  expect(location.history).toEqual(['/history', '/', '/history'])
  expect(await screen.findByText('No deliveries yet.')).toBeInTheDocument()

  act(() => location.navigate('/'))
  expect(queueLink).toHaveAttribute('aria-current', 'page')
  act(() => location.navigate('/history'))
  expect(historyLink).toHaveAttribute('aria-current', 'page')
  expect(await screen.findByText('No deliveries yet.')).toBeInTheDocument()
})
