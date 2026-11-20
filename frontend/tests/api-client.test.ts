import { describe, expect, it, vi } from 'vitest'
import { apiClient } from '../src/api/client'
import { ApiError } from '../src/api/types'

describe('apiClient', () => {
  it('decodes successful queue responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          article_count: 0,
          draft_bundles: [],
          ungrouped_articles: [],
        }),
      ),
    )
    await expect(apiClient.queue()).resolves.toEqual({
      article_count: 0,
      draft_bundles: [],
      ungrouped_articles: [],
    })
  })

  it('turns network failures into retryable ApiError values', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('failed')
      }),
    )
    await expect(apiClient.queue()).rejects.toMatchObject({ status: 0 })
  })

  it('preserves abort errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new DOMException('aborted', 'AbortError')
      }),
    )
    await expect(apiClient.queue()).rejects.toMatchObject({
      name: 'AbortError',
    })
  })

  it('decodes problem payloads on send', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json(
          { code: 'send_in_progress', detail: 'busy' },
          { status: 409 },
        ),
      ),
    )
    await expect(apiClient.send({ article_id: 'a' })).rejects.toBeInstanceOf(
      ApiError,
    )
  })

  it('sends bundle reorder requests with the complete membership', async () => {
    const fetchMock = vi.fn(async () => Response.json({ bundle_id: 'b1' }))
    vi.stubGlobal('fetch', fetchMock)
    await apiClient.reorderBundle('b1', { article_ids: ['a', 'b'] })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/draft-bundles/b1/order',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ article_ids: ['a', 'b'] }),
      }),
    )
  })

  it('creates draft bundles with an optional title', async () => {
    const fetchMock = vi.fn(async () => Response.json({ bundle_id: 'b1' }))
    vi.stubGlobal('fetch', fetchMock)
    await apiClient.createDraftBundle({ title: 'Trip', article_ids: ['a'] })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/draft-bundles',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ title: 'Trip', article_ids: ['a'] }),
      }),
    )
  })

  it('deletes empty draft bundles in one request', async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ deleted_bundle_ids: ['b1', 'b2'] }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(apiClient.deleteEmptyDraftBundles()).resolves.toEqual({
      deleted_bundle_ids: ['b1', 'b2'],
    })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/draft-bundles/empty',
      expect.objectContaining({ method: 'DELETE' }),
    )
  })

  it('moves articles to a bundle or ungroups them', async () => {
    const fetchMock = vi.fn(async () => Response.json({}))
    vi.stubGlobal('fetch', fetchMock)
    await apiClient.moveArticles({ article_ids: ['a'], draft_bundle_id: 'b1' })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/articles/grouping',
      expect.objectContaining({ method: 'PATCH' }),
    )
    await apiClient.moveArticles({ article_ids: ['a'], draft_bundle_id: null })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
