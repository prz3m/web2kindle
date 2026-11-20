import { expect, test } from '@playwright/test'
import { mockApi } from './support/mock-api'

test('navigation supports direct visits, refresh, and browser history', async ({
  page,
}) => {
  await mockApi(page)
  await page.goto('/history')
  const historyLink = page.getByRole('link', { name: 'History', exact: true })
  const queueLink = page.getByRole('link', { name: 'Queue', exact: true })
  await expect(
    page.getByRole('heading', { name: 'History', exact: true }),
  ).toBeVisible()
  await expect(historyLink).toHaveAttribute('aria-current', 'page')
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'History', exact: true }),
  ).toBeVisible()

  await queueLink.click()
  await expect(page).toHaveURL('/')
  await expect(queueLink).toHaveAttribute('aria-current', 'page')
  await expect(historyLink).not.toHaveAttribute('aria-current', 'page')
  await expect(
    page.getByRole('heading', { name: 'History', exact: true }),
  ).toHaveCount(0)

  await page.goBack()
  await expect(page).toHaveURL('/history')
  await expect(
    page.getByRole('heading', { name: 'History', exact: true }),
  ).toBeVisible()
  await page.goForward()
  await expect(page).toHaveURL('/')
  await expect(queueLink).toHaveAttribute('aria-current', 'page')
})

test('history shows the resolved bundle title and article order', async ({
  page,
}) => {
  await mockApi(page, {
    '/api/history': {
      bundles: [
        {
          bundle_id: '20260901T090000000000Z',
          sent_at: '2026-09-01T09:00:00Z',
          title: 'Saved bundle',
          article_count: 2,
          articles: [
            {
              identifier: 'b',
              title: 'Beta',
              language: 'en',
              source_url: 'https://news.example.com/b',
              source_host: 'news.example.com',
              captured_at: '2026-09-01T08:31:00Z',
            },
            {
              identifier: 'a',
              title: 'Alpha',
              language: 'en',
              source_url: 'https://example.com/a',
              source_host: 'example.com',
              captured_at: '2026-09-01T08:30:00Z',
            },
          ],
        },
      ],
    },
  })
  await page.goto('/')
  await page.getByRole('link', { name: 'History', exact: true }).click()
  await expect(page.getByText('Saved bundle')).toBeVisible()
  await page.getByText('Saved bundle').click()
  await expect(page.getByText('Beta')).toBeVisible()
  await expect(page.getByText('Alpha')).toBeVisible()
})
