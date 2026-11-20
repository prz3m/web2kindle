import { expect, it, vi } from 'vitest'
import type { ArticleSummary, QueueResponse } from '../src/api/types'
import {
  moveArticlesInQueue,
  persistArticlesMove,
} from '../src/features/queue/moveArticles'
import { selectionReducer } from '../src/features/queue/useArticleSelection'

const article = (identifier: string): ArticleSummary => ({
  identifier,
  title: identifier,
  language: 'en',
  source_url: 'https://example.com',
  source_host: 'example.com',
  captured_at: '2026-11-19T08:00:00Z',
})
const data: QueueResponse = {
  article_count: 6,
  ungrouped_articles: [article('recent')],
  to_send_articles: [article('queued')],
  draft_bundles: [
    {
      bundle_id: 'bundle',
      title: 'Reading',
      created_at: '',
      article_count: 4,
      articles: ['a', 'b', 'c', 'd'].map(article),
    },
  ],
}

it('moves the group in source order using one request and updates counts', () => {
  const move = moveArticlesInQueue(data, ['c', 'a'], 'to-send')!
  expect(move.request).toEqual({
    article_ids: ['a', 'c'],
    destination: 'to_send',
  })
  expect(move.data.to_send_articles.map((a) => a.identifier)).toEqual([
    'queued',
    'a',
    'c',
  ])
  expect(move.data.draft_bundles[0].article_count).toBe(2)
  expect(data.draft_bundles[0].article_count).toBe(4)
})

it('inserts a whole group at the bundle position after removing selected cards', () => {
  const move = moveArticlesInQueue(data, ['a', 'c'], 'bundle', 'd')!
  expect(move.request.position).toBe(1)
  expect(move.data.draft_bundles[0].articles.map((a) => a.identifier)).toEqual([
    'b',
    'a',
    'c',
    'd',
  ])
  expect(moveArticlesInQueue(data, ['a', 'b'], 'bundle', 'a')).toBeUndefined()
})

it('rejects missing, mixed-source, sending and unchanged groups', () => {
  expect(moveArticlesInQueue(data, ['missing'], null)).toBeUndefined()
  expect(moveArticlesInQueue(data, ['recent', 'a'], 'to-send')).toBeUndefined()
  expect(moveArticlesInQueue(data, ['a'], 'missing')).toBeUndefined()
  expect(moveArticlesInQueue(data, ['recent'], null)).toBeUndefined()
  const sending = {
    ...data,
    to_send_articles: [{ ...article('queued'), sending_at: 'now' }],
  }
  expect(moveArticlesInQueue(sending, ['queued'], null)).toBeUndefined()
})

it('restores the whole snapshot on API failure', async () => {
  const update = vi.fn()
  const reload = vi.fn()
  const persist = vi.fn().mockRejectedValue(new Error('Move failed'))
  await expect(
    persistArticlesMove(
      data,
      ['a', 'c'],
      null,
      undefined,
      update,
      persist,
      reload,
    ),
  ).rejects.toThrow('Move failed')
  expect(persist).toHaveBeenCalledTimes(1)
  expect(update).toHaveBeenLastCalledWith(data)
  expect(reload).not.toHaveBeenCalled()
})

it('toggles selection only within its source container and supports replacing it', () => {
  let state = { containerId: null as string | null, ids: [] as string[] }
  const select = (containerId: string | null, id: string, toggle = true) => {
    state = selectionReducer(state, {
      type: 'select',
      containerId,
      id,
      toggle,
    })
  }
  select('bundle', 'a')
  select('bundle', 'b')
  select('bundle', 'a')
  expect(state.ids).toEqual(['b'])
  select('other-bundle', 'c')
  expect(state.ids).toEqual(['c'])
  select('other-bundle', 'd', false)
  expect(state.ids).toEqual(['d'])
  expect(selectionReducer(state, { type: 'clear' }).ids).toEqual([])
})
