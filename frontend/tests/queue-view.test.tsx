import { describe, expect, it, vi } from 'vitest'
import type { DraftBundleSummary, QueueResponse } from '../src/api/types'
import {
  moveArticleInQueue,
  persistArticleMove,
} from '../src/features/queue/queueMove'

const alpha = {
  identifier: 'a',
  title: 'Alpha',
  language: 'en',
  source_url: 'https://blog.example.com/a',
  source_host: 'blog.example.com',
  captured_at: '2026-09-01T08:30:00Z',
}

const beta = {
  identifier: 'b',
  title: 'Beta',
  language: 'en',
  source_url: 'about:blank',
  source_host: null,
  captured_at: '2026-09-01T08:31:00Z',
}

const gamma = {
  identifier: 'c',
  title: 'Gamma',
  language: 'en',
  source_url: 'https://news.example.com/c',
  source_host: 'news.example.com',
  captured_at: '2026-09-01T08:32:00Z',
}

function bundle(
  bundleId: string,
  title: string | null,
  articles: DraftBundleSummary['articles'],
): DraftBundleSummary {
  return {
    bundle_id: bundleId,
    title,
    created_at: '2026-09-01T07:00:00Z',
    article_count: articles.length,
    articles,
  }
}

const queuePayload = (
  overrides: Partial<QueueResponse> = {},
): QueueResponse => ({
  article_count: 2,
  to_send_articles: [],
  draft_bundles: [],
  ungrouped_articles: [alpha, beta],
  ...overrides,
})

describe('article movement', () => {
  const data = queuePayload({
    article_count: 3,
    draft_bundles: [
      bundle('one', 'One', [beta]),
      bundle('two', 'Two', [gamma]),
    ],
    ungrouped_articles: [alpha],
  })

  it('moves one article to an exact bundle position and preserves empty bundles', () => {
    const intoBundle = moveArticleInQueue(data, 'a', 'one', 'b')
    expect(intoBundle?.position).toBe(0)
    expect(intoBundle?.data.ungrouped_articles).toEqual([])
    expect(
      intoBundle?.data.draft_bundles[0].articles.map(
        (article) => article.identifier,
      ),
    ).toEqual(['a', 'b'])

    const acrossBundles = moveArticleInQueue(data, 'b', 'two', 'c')
    expect(acrossBundles?.data.draft_bundles[0].articles).toEqual([])
    expect(acrossBundles?.data.draft_bundles[0].article_count).toBe(0)
    expect(
      acrossBundles?.data.draft_bundles[1].articles.map(
        (article) => article.identifier,
      ),
    ).toEqual(['b', 'c'])

    const withinBundle = moveArticleInQueue(
      acrossBundles!.data,
      'c',
      'two',
      'b',
    )
    expect(withinBundle?.position).toBe(0)
    expect(
      withinBundle?.data.draft_bundles[1].articles.map(
        (article) => article.identifier,
      ),
    ).toEqual(['c', 'b'])

    const toSource = moveArticleInQueue(data, 'b', null)
    expect(toSource?.data.draft_bundles[0].articles).toEqual([])
    expect(
      toSource?.data.ungrouped_articles.map((article) => article.identifier),
    ).toEqual(['a', 'b'])
  })

  it('updates optimistically and restores the snapshot when persistence fails', async () => {
    const updates: QueueResponse[] = []
    const failure = new Error('Move failed')
    const persist = vi.fn().mockRejectedValue(failure)
    const reload = vi.fn()

    await expect(
      persistArticleMove(
        data,
        'a',
        'one',
        'b',
        (next) => updates.push(next),
        persist,
        reload,
      ),
    ).rejects.toThrow('Move failed')

    expect(updates).toHaveLength(2)
    expect(updates[0]).not.toBe(data)
    expect(updates[1]).toBe(data)
    expect(persist).toHaveBeenCalledWith({
      article_ids: ['a'],
      draft_bundle_id: 'one',
      position: 0,
    })
    expect(reload).not.toHaveBeenCalled()
  })

  it('keeps the optimistic state and reloads after persistence succeeds', async () => {
    const updates: QueueResponse[] = []
    const persist = vi.fn().mockResolvedValue({})
    const reload = vi.fn().mockResolvedValue(undefined)

    await expect(
      persistArticleMove(
        data,
        'a',
        'one',
        undefined,
        (next) => updates.push(next),
        persist,
        reload,
      ),
    ).resolves.toBe(true)

    expect(updates).toHaveLength(1)
    expect(
      updates[0].draft_bundles[0].articles.map((article) => article.identifier),
    ).toEqual(['b', 'a'])
    expect(reload).toHaveBeenCalledOnce()
  })
})
