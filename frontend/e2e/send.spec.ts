import { expect, test } from '@playwright/test'
import { mockApi } from './support/mock-api'

test('retries a failed individual delivery', async ({ page }) => {
  await mockApi(page, {
    '/api/queue': {
      article_count: 1,
      ungrouped_articles: [],
      draft_bundles: [],
      to_send_articles: [],
      delivery_articles: [
        {
          send_error: 'Previous delivery failed',
          identifier: 'a',
          title: 'Alpha',
          language: 'en',
          source_url: 'https://example.com/a',
          source_host: 'example.com',
          captured_at: '2026-09-01T08:30:00Z',
        },
      ],
    },
    '/api/history': { bundles: [] },
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Retry Alpha' }).click()
  await expect(page.getByText('Queued for individual delivery.')).toBeVisible()
})
