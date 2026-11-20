import { render } from './render'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { HistoryView } from '../src/features/history/HistoryView'

const delivery = (index: number) => ({
  bundle_id: String(index).padStart(3, '0'),
  sent_at: '2026-11-16T10:42:00Z',
  title: `Delivery ${index}`,
  article_count: 2,
  articles: [
    {
      identifier: 'b',
      title: 'Second',
      source_url: 'https://example.com/b',
      captured_at: '2026-11-15T10:00:00Z',
    },
    {
      identifier: 'a',
      title: 'First',
      source_url: 'javascript:alert(1)',
      captured_at: '2026-11-15T09:00:00Z',
    },
  ],
})

it('renders the delivery details in their saved order and only links safe URLs', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(Response.json({ bundles: [delivery(1)] })),
  )
  render(<HistoryView refreshKey={0} />)
  expect(await screen.findByText('1 delivery')).toBeInTheDocument()
  await userEvent.click(screen.getByText('Delivery 1'))
  const details = screen.getByText('Delivery 1').closest('details')!
  expect(
    within(details).getByRole('link', { name: 'https://example.com/b' }),
  ).toHaveAttribute('href', 'https://example.com/b')
  expect(
    within(details).queryByRole('link', { name: 'javascript:alert(1)' }),
  ).not.toBeInTheDocument()
  expect(
    within(details)
      .getByText('Second')
      .compareDocumentPosition(within(details).getByText('First')) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})

it('paginates 50 deliveries and supports moving back', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      Response.json({
        bundles: Array.from({ length: 51 }, (_, i) => delivery(i)),
      }),
    ),
  )
  render(<HistoryView refreshKey={0} />)
  expect(await screen.findByText('Showing 1–50 of 51')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Next page' }))
  expect(screen.getByText('Showing 51–51 of 51')).toBeInTheDocument()
  expect(screen.getByText('Delivery 0')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Previous page' }))
  expect(screen.getByText('Showing 1–50 of 51')).toBeInTheDocument()
})

it('allows retrying a failed history request', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(Response.json({ bundles: [] })),
  )
  render(<HistoryView refreshKey={0} />)
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await screen.findByText('No deliveries yet.')).toBeInTheDocument()
})
