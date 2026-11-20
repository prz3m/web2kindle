import type { Page, Route } from '@playwright/test'

export async function mockApi(
  page: Page,
  overrides: Record<string, unknown> = {},
) {
  const bundleState: { bundles: Array<Record<string, unknown>> } = {
    bundles: [],
  }
  if (overrides['/api/history']) {
    bundleState.bundles = (
      overrides['/api/history'] as { bundles: Array<Record<string, unknown>> }
    ).bundles
  }

  await page.route('**/*', async (route: Route) => {
    const path = new URL(route.request().url()).pathname
    const request = route.request()
    if (!path.startsWith('/api/')) return route.continue()

    if (path in overrides && request.method() === 'GET') {
      const value = overrides[path]
      if (value === 'abort') return route.abort()
      return route.fulfill({ json: value })
    }
    if (path === '/api/send-status')
      return route.fulfill({ json: { status: 'idle' } })
    if (path === '/api/queue')
      return route.fulfill({
        json: { article_count: 0, draft_bundles: [], ungrouped_articles: [] },
      })
    if (path === '/api/history') return route.fulfill({ json: bundleState })
    if (path === '/api/send' && request.method() === 'POST') {
      const body = request.postDataJSON() as {
        draft_bundle_id?: string
        article_id?: string
      }
      if (body.article_id)
        return route.fulfill({
          json: {
            status: 'queued',
            article_count: 1,
            bundle_id: null,
            sent_at: null,
            title: null,
          },
        })
      bundleState.bundles.unshift({
        bundle_id: '20260901T090000000000Z',
        sent_at: '2026-09-01T09:00:00Z',
        title: 'Saved bundle',
        article_count: 2,
        articles: [],
      })
      return route.fulfill({
        json: {
          status: 'sent',
          article_count: 2,
          bundle_id: body.draft_bundle_id ?? 'sent-bundle',
          sent_at: '2026-09-01T09:00:00Z',
          title: 'Saved bundle',
        },
      })
    }
    if (path === '/api/draft-bundles' && request.method() === 'POST') {
      return route.fulfill({
        json: {
          bundle_id: 'b1',
          title: null,
          created_at: '2026-09-01T07:00:00Z',
          article_count: 0,
          articles: [],
        },
      })
    }
    if (path === '/api/draft-bundles/empty' && request.method() === 'DELETE') {
      return route.fulfill({ json: { deleted_bundle_ids: [] } })
    }
    if (
      path.startsWith('/api/draft-bundles/') &&
      request.method() === 'PATCH'
    ) {
      const title = (request.postDataJSON() as { title: string }).title
      return route.fulfill({
        json: {
          bundle_id: path.split('/').at(-1),
          title,
          created_at: '2026-09-01T07:00:00Z',
          article_count: 0,
          articles: [],
        },
      })
    }
    if (
      path.startsWith('/api/draft-bundles/') &&
      request.method() === 'DELETE'
    ) {
      return route.fulfill({ json: { status: 'deleted' } })
    }
    return route.fulfill({ json: {} })
  })
}
