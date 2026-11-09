import { expect, type Locator, type Page, test } from '@playwright/test'
import { mockApi } from './support/mock-api'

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
  source_url: 'https://news.example.com/b',
  source_host: 'news.example.com',
  captured_at: '2026-09-01T08:31:00Z'
}

const gamma = {
  identifier: 'c',
  title: 'Gamma',
  language: 'en',
  source_url: 'https://journal.example.com/c',
  source_host: 'journal.example.com',
  captured_at: '2026-09-01T08:32:00Z'
}

test('shows the split workspace and creates a focused empty bundle first', async ({ page }) => {
  await mockApi(page, {
    '/api/queue': {
      article_count: 2,
      draft_bundles: [],
      ungrouped_articles: [alpha, beta]
    }
  })

  await page.goto('/')
  await expect(page.getByRole('complementary', { name: 'Inbox' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Bundles' })).toBeVisible()
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  await expect(page.getByText('Alpha')).toBeVisible()

  await page.getByRole('button', { name: 'New bundle' }).click()
  const title = page.getByRole('textbox', { name: 'Bundle title' })
  await expect(title).toBeFocused()
  await title.fill('Reading')
  await title.press('Enter')
  await expect(page.getByRole('heading', { name: 'Reading' })).toBeVisible()
})

test('keeps bundle actions usable on a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockApi(page, {
    '/api/queue': {
      article_count: 0,
      draft_bundles: [{
        bundle_id: 'empty',
        title: 'Empty',
        created_at: '2026-09-01T07:00:00Z',
        article_count: 0,
        articles: []
      }],
      ungrouped_articles: []
    }
  })

  await page.goto('/')

  await expect(page.getByRole('button', { name: 'Delete empty bundles' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'New bundle' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('drags articles between every destination and into an exact bundle position', async ({ page }) => {
  type Article = typeof alpha & { queued_for_send_at?: string | null }
  type Bundle = {
    bundle_id: string
    title: string
    created_at: string
    article_count: number
    articles: Article[]
  }
  const queueState: {
    article_count: number
    draft_bundles: Bundle[]
    ungrouped_articles: Article[]
    to_send_articles: Article[]
  } = {
    article_count: 3,
    draft_bundles: [
      {
        bundle_id: 'b1',
        title: 'Reading',
        created_at: '2026-09-01T07:00:00Z',
        article_count: 1,
        articles: [beta]
      },
      {
        bundle_id: 'b2',
        title: 'Research',
        created_at: '2026-09-01T06:00:00Z',
        article_count: 1,
        articles: [gamma]
      }
    ],
    ungrouped_articles: [alpha],
    to_send_articles: []
  }
  const requests: Array<{ article_ids: string[]; draft_bundle_id?: string | null; destination?: 'to_send'; position?: number }> = []

  await mockApi(page)
  await page.route('**/api/queue', (route) => route.fulfill({ json: queueState }))
  await page.route('**/api/articles/grouping', async (route) => {
    const body = route.request().postDataJSON() as (typeof requests)[number]
    requests.push(body)
    const articleId = body.article_ids[0]
    let moved = queueState.ungrouped_articles.find((article) => article.identifier === articleId)
    queueState.ungrouped_articles = queueState.ungrouped_articles.filter(
      (article) => article.identifier !== articleId
    )
    moved ??= queueState.to_send_articles.find((article) => article.identifier === articleId)
    queueState.to_send_articles = queueState.to_send_articles.filter((article) => article.identifier !== articleId)
    for (const bundle of queueState.draft_bundles) {
      const found = bundle.articles.find((article) => article.identifier === articleId)
      if (found) moved = found
      bundle.articles = bundle.articles.filter((article) => article.identifier !== articleId)
      bundle.article_count = bundle.articles.length
    }
    if (moved) moved = { ...moved, queued_for_send_at: null }
    if (moved && body.destination === 'to_send') {
      queueState.to_send_articles.push({ ...moved, queued_for_send_at: '2026-11-09T10:00:00Z' })
    } else if (moved && body.draft_bundle_id) {
      const target = queueState.draft_bundles.find((bundle) => bundle.bundle_id === body.draft_bundle_id)
      target?.articles.splice(body.position ?? target.articles.length, 0, moved)
      if (target) target.article_count = target.articles.length
    } else if (moved) {
      queueState.ungrouped_articles.push(moved)
    }
    await route.fulfill({ json: { status: 'moved' } })
  })

  await page.goto('/')

  await dragArticle(
    page,
    'Alpha',
    page.locator('[data-article-id="b"]'),
    async (draggedRow) => {
      await expect(draggedRow).toHaveAttribute('data-dragging', 'true')
      const style = await draggedRow.evaluate((element) => {
        const computed = getComputedStyle(element)
        return { backgroundColor: computed.backgroundColor, opacity: computed.opacity }
      })
      expect(style.opacity).toBe('1')
      expect(style.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    }
  )
  await expect.poll(() => requests.length).toBe(1)
  expect(requests[0]).toEqual({ article_ids: ['a'], draft_bundle_id: 'b1', position: 0 })
  await expect(page.getByRole('button', { name: 'Move Beta' })).toHaveAttribute(
    'aria-disabled',
    'false'
  )
  await expect(page.locator('[data-dnd-dropping]')).toHaveCount(0)

  await dragArticle(page, 'Beta', page.locator('[data-article-id="c"]'))
  await expect.poll(() => requests.length).toBe(2)
  expect(requests[1]).toEqual({ article_ids: ['b'], draft_bundle_id: 'b2', position: 0 })
  await expect(page.getByRole('button', { name: 'Move Beta' })).toHaveAttribute(
    'aria-disabled',
    'false'
  )
  await expect(page.locator('[data-dnd-dropping]')).toHaveCount(0)

  await dragArticle(page, 'Gamma', page.locator('[data-article-id="b"]'))
  await expect.poll(() => requests.length).toBe(3)
  expect(requests[2]).toEqual({ article_ids: ['c'], draft_bundle_id: 'b2', position: 0 })
  await expect(page.locator('[data-dnd-dropping]')).toHaveCount(0)

  await dragArticle(page, 'Beta', page.locator('[data-source-drop]'))
  await expect.poll(() => requests.length).toBe(4)
  expect(requests[3]).toEqual({ article_ids: ['b'], draft_bundle_id: null })
  await expect(page.locator('[data-dnd-dropping]')).toHaveCount(0)
  await expect(page.locator('[data-container-id="source"][data-article-id="b"]')).toBeVisible()

  await dragArticle(page, 'Beta', page.getByRole('complementary', { name: 'To send', exact: true }))
  await expect.poll(() => requests.length).toBe(5)
  expect(requests[4]).toEqual({ article_ids: ['b'], destination: 'to_send' })
  await expect(page.locator('[data-container-id="to-send"][data-article-id="b"]')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cancel Beta' })).toHaveCount(0)
  await dragArticle(page, 'Beta', page.locator('[data-source-drop]'))
  await expect.poll(() => requests.length).toBe(6)
  await expect(page.locator('[data-container-id="source"][data-article-id="b"]')).toBeVisible()

})

async function dragArticle(
  page: Page,
  title: string,
  target: Locator,
  duringDrag?: (draggedRow: Locator) => Promise<void>
) {
  const handle = page.getByRole('button', { name: `Move ${title}` })
  const draggedRow = handle.locator('xpath=ancestor::li[1]')
  const source = await draggedRow.getAttribute('data-container-id') === 'source'
    ? draggedRow.getByText(title, { exact: true })
    : handle
  await source.scrollIntoViewIfNeeded()
  const sourceBox = await source.boundingBox()
  if (!sourceBox) throw new Error(`Could not measure drag from ${title}`)

  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(sourceBox.x + sourceBox.width / 2 + 8, sourceBox.y + sourceBox.height / 2 + 8, { steps: 3 })
  await expect(draggedRow).toHaveAttribute('data-dragging', 'true')
  await duringDrag?.(draggedRow)
  await target.scrollIntoViewIfNeeded()
  const targetBox = await target.boundingBox()
  if (!targetBox) throw new Error(`Could not measure drop target for ${title}`)
  await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + Math.min(8, targetBox.height / 2), { steps: 12 })
  await page.mouse.up()
  await expect(page.locator('[data-dnd-dropping], [data-dnd-placeholder]')).toHaveCount(0)
}


test('keeps bundles below the Inbox while scrolling the page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 })
  await mockApi(page, {
    '/api/queue': {
      article_count: 1,
      ungrouped_articles: [alpha],
      to_send_articles: [],
      draft_bundles: Array.from({ length: 3 }, (_, index) => ({
        bundle_id: `scroll-${index}`,
        title: `Reading ${index}`,
        created_at: alpha.captured_at,
        article_count: 0,
        articles: []
      }))
    }
  })
  await page.goto('/')
  const inbox = page.getByRole('complementary', { name: 'Inbox' })
  const bundles = page.getByRole('region', { name: 'Bundles' })
  await expect(page.getByRole('heading', { name: 'Reading 2' })).toBeVisible()
  for (const scrollY of [200, 350, 500]) {
    await page.evaluate((y) => window.scrollTo(0, y), scrollY)
    const inboxBox = await inbox.boundingBox()
    const bundlesBox = await bundles.boundingBox()
    expect(inboxBox).not.toBeNull()
    expect(bundlesBox).not.toBeNull()
    expect(bundlesBox!.y).toBeGreaterThanOrEqual(inboxBox!.y + inboxBox!.height)
  }
})
