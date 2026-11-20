import { expect, test, type Page } from '@playwright/test'
import { mockApi } from './support/mock-api'

const empty = {
  article_count: 0,
  ungrouped_articles: [],
  to_send_articles: [],
  delivery_articles: [],
  draft_bundles: [],
}
const titles = [
  'The art of slow living',
  'A better morning routine',
  'Designing for focus',
  'A weekend in Kyoto',
  'The perfect sourdough',
  'Reading in a digital age',
]
const paths = [
  'journal/the-art-of-slow-living',
  'wellbeing/a-better-morning-routine',
  'design/designing-for-deep-focus',
  'travel/a-weekend-guide-to-kyoto',
  'recipes/the-perfect-sourdough',
  'ideas/reading-in-a-digital-age',
]
const articles = titles.map((title, index) => ({
  identifier: `recent-${index}`,
  title,
  language: 'en',
  source_host: 'example.com',
  source_url: `https://example.com/${paths[index]}`,
  captured_at: `2026-11-${String(13 - index).padStart(2, '0')}T08:00:00Z`,
}))
const populated = {
  ...empty,
  article_count: 12,
  ungrouped_articles: articles,
  to_send_articles: articles
    .slice(0, 3)
    .map((article, index) => ({ ...article, identifier: `queue-${index}` })),
  draft_bundles: [
    {
      bundle_id: 'webdesign',
      title: 'Webdesign',
      created_at: '2026-11-13T08:00:00Z',
      article_count: 3,
      articles: articles.slice(0, 3).map((article, index) => ({
        ...article,
        identifier: `bundle-${index}`,
      })),
    },
  ],
}

test('matches the empty board with full-width alternating sections', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1200, height: 647 })
  await mockApi(page, { '/api/queue': empty })
  await page.goto('/')
  await expect(page.getByText('Loading queue…')).toHaveCount(0)
  await expect(page.getByText('No recent articles yet.')).toBeVisible()
  await expect(page.getByText('No articles queued.')).toBeVisible()
  await expect(page.getByText('No bundles created yet.')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Move all to queue' }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Send all', exact: true }),
  ).toHaveCount(0)
  await expect(page.getByText('Pending queue')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  for (const [index, name] of [
    'Recent articles',
    'Queue',
    'Bundles',
  ].entries()) {
    const section = page.getByRole('region', { name, exact: true })
    await expect(section).toHaveCSS(
      'background-color',
      index === 1 ? 'rgb(252, 252, 252)' : 'rgb(245, 246, 250)',
    )
    const bounds = await section.boundingBox()
    expect(bounds).toMatchObject({
      x: 0,
      y: 50 + 183 * index,
      width: 1200,
      height: 183,
    })
  }
  await page.screenshot({
    path: testInfo.outputPath('queue-empty.png'),
    fullPage: true,
  })
})

test('renders the populated sections with wrapping article columns', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1200, height: 838 })
  await mockApi(page, { '/api/queue': populated })
  await page.goto('/')
  await expect(
    page.getByRole('button', { name: 'Move all to queue' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Send all', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Create bundle' }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Refresh queue' })).toHaveCount(
    0,
  )
  await expect(
    page.getByRole('button', { name: 'Rename', exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Delete empty bundles' }),
  ).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  const recent = page.getByRole('region', {
    name: 'Recent articles',
    exact: true,
  })
  const queued = page.getByRole('region', { name: 'Queue', exact: true })
  const bundles = page.getByRole('region', { name: 'Bundles', exact: true })
  const bundle = page.getByRole('region', { name: 'Webdesign', exact: true })
  const firstCard = (await recent.locator('article').first().boundingBox())!
  const thirdCard = (await recent.locator('article').nth(2).boundingBox())!
  expect(thirdCard.y).toBe(firstCard.y)
  expect(firstCard.width).toBeCloseTo((1104 - 2 * 16) / 3, 1)
  expect(await recent.boundingBox()).toMatchObject({
    x: 0,
    y: 50,
    width: 1200,
    height: 294,
  })
  expect(await queued.boundingBox()).toMatchObject({
    x: 0,
    y: 344,
    width: 1200,
    height: 183,
  })
  expect(await bundles.boundingBox()).toMatchObject({
    x: 0,
    y: 527,
    width: 1200,
    height: 263,
  })
  expect(await recent.locator('article').nth(3).boundingBox()).toMatchObject({
    x: 48,
    y: 233,
    height: 91,
  })
  expect(await bundle.boundingBox()).toMatchObject({
    x: 48,
    y: 599,
    width: 1104,
    height: 171,
  })
  await expect(bundle.locator('article')).toHaveCount(3)
  const card = recent.locator('article').first()
  await expect(card.locator('time')).toHaveText('2026-11-13')
  await expect(card.locator('a')).toHaveCSS('text-overflow', 'ellipsis')
  const urlBounds = (await card.locator('a').boundingBox())!
  const urlContainerBounds = (await card
    .locator('a')
    .locator('..')
    .boundingBox())!
  expect(urlBounds.width).toBeLessThan(urlContainerBounds.width)
  await expect(card.locator('[data-card-actions]')).toHaveCSS('opacity', '0')
  await page.screenshot({
    path: testInfo.outputPath('queue-populated.png'),
    fullPage: true,
  })
  await card
    .getByRole('button', { name: 'Move The art of slow living', exact: true })
    .focus()
  await expect(card.locator('[data-card-actions]')).toHaveCSS('opacity', '1')
  await expect(
    card.getByRole('combobox', { name: 'Move The art of slow living to' }),
  ).toBeEnabled()

  await page.setViewportSize({ width: 1920, height: 1000 })
  const wideCards = await recent.locator('article').evaluateAll((cards) =>
    cards.map((card) => {
      const { width, y } = card.getBoundingClientRect()
      return { width, y }
    }),
  )
  expect(wideCards[3].y).toBe(wideCards[0].y)
  expect(wideCards[4].y).toBeGreaterThan(wideCards[0].y)
  for (const card of wideCards) {
    expect(card.width).toBeGreaterThanOrEqual(320)
    expect(card.width).toBeLessThanOrEqual(480)
  }

  await page.setViewportSize({ width: 600, height: 1000 })
  expect((await recent.locator('article').first().boundingBox())!.width).toBe(
    480,
  )
})

test('keeps the same card gaps when grids contain only two articles', async ({
  page,
}) => {
  const sparse = structuredClone(populated)
  sparse.ungrouped_articles = sparse.ungrouped_articles.slice(0, 2)
  sparse.to_send_articles = sparse.to_send_articles.slice(0, 2)
  sparse.draft_bundles[0].articles = sparse.draft_bundles[0].articles.slice(
    0,
    2,
  )
  sparse.draft_bundles[0].article_count = 2
  sparse.article_count = 6
  await mockApi(page, { '/api/queue': sparse })
  await page.setViewportSize({ width: 1920, height: 1000 })
  await page.goto('/')
  await expect(
    page.getByRole('button', { name: 'Move all to queue' }),
  ).toBeVisible()

  for (const width of [1920, 1200]) {
    await page.setViewportSize({ width, height: 1000 })
    for (const name of ['Recent articles', 'Queue', 'Webdesign']) {
      const cards = page
        .getByRole('region', { name, exact: true })
        .locator('article')
      await expect(cards).toHaveCount(2)
      const first = (await cards.nth(0).boundingBox())!
      const second = (await cards.nth(1).boundingBox())!
      expect(second.y).toBe(first.y)
      expect(second.x - first.x - first.width).toBeCloseTo(16, 1)
    }
  }
})

test('shows sending progress as a snackbar without a status header', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1200, height: 838 })
  await mockApi(page, {
    '/api/queue': {
      ...populated,
      delivery_articles: [
        {
          ...articles[0],
          identifier: 'active-1',
          sending_at: '2026-11-19T08:00:00Z',
        },
      ],
    },
    '/api/send-status': { status: 'sending', pending_individual_sends: 2 },
  })
  await page.goto('/')
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Sending articles (2 remaining)' }),
  ).toHaveText('Sending articles (2 remaining)')
  await expect(
    page.getByRole('region', { name: 'Delivery status' }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Send all', exact: true }),
  ).toBeDisabled()
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    path: testInfo.outputPath('queue-sending.png'),
    fullPage: true,
  })
})

test('shows a dashed drop position without highlighting sections', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1920, height: 1200 })
  const state = structuredClone(populated)
  await mockApi(page, { '/api/queue': state })
  await page.route('**/api/articles/grouping', async (route) => {
    const body = route.request().postDataJSON() as {
      article_ids: string[]
      destination?: string
      draft_bundle_id?: string
      position?: number
    }
    const moved = [
      ...state.ungrouped_articles,
      ...state.to_send_articles,
      ...state.draft_bundles.flatMap((bundle) => bundle.articles),
    ].filter((article) => body.article_ids.includes(article.identifier))
    state.ungrouped_articles = state.ungrouped_articles.filter(
      (article) => !body.article_ids.includes(article.identifier),
    )
    state.to_send_articles = state.to_send_articles.filter(
      (article) => !body.article_ids.includes(article.identifier),
    )
    for (const bundle of state.draft_bundles) {
      bundle.articles = bundle.articles.filter(
        (article) => !body.article_ids.includes(article.identifier),
      )
      bundle.article_count = bundle.articles.length
    }
    if (body.destination === 'to_send') state.to_send_articles.push(...moved)
    else if (body.draft_bundle_id) {
      const bundle = state.draft_bundles.find(
        (candidate) => candidate.bundle_id === body.draft_bundle_id,
      )!
      bundle.articles.splice(
        body.position ?? bundle.articles.length,
        0,
        ...moved,
      )
      bundle.article_count = bundle.articles.length
    } else state.ungrouped_articles.push(...moved)
    await route.fulfill({ json: { status: 'moved' } })
  })
  await page.goto('/')
  const recent = page.getByRole('region', {
    name: 'Recent articles',
    exact: true,
  })
  const queue = page.getByRole('region', { name: 'Queue', exact: true })
  const bundle = page.getByRole('region', { name: 'Webdesign', exact: true })
  const row = (id: string) =>
    page.locator(`[data-article-id="${id}"]:not([data-dnd-placeholder])`)
  const moveControl = row('recent-0').getByRole('combobox')
  await moveControl.focus()
  await moveControl.selectOption('to-send')
  await expect(queue.locator('[data-article-id="recent-0"]')).toBeVisible()
  await expect(row('recent-0').getByRole('combobox')).toBeFocused()
  await row('recent-0').getByRole('combobox').selectOption('webdesign')
  await expect(bundle.locator('[data-article-id="recent-0"]')).toBeVisible()
  await expect(row('recent-0').getByRole('combobox')).toBeFocused()

  const handle = row('recent-0').getByRole('button', {
    name: 'Move The art of slow living',
    exact: true,
  })
  await handle.scrollIntoViewIfNeeded()
  const from = (await handle.boundingBox())!
  const to = (await recent.boundingBox())!
  await page.mouse.move(from.x + 20, from.y + 10)
  await page.mouse.down()
  await page.mouse.move(from.x + 30, from.y + 10, { steps: 4 })
  await expect(row('recent-0')).toHaveAttribute('data-dragging', 'true')
  await page.mouse.move(to.x + to.width - 80, to.y + 90, { steps: 30 })
  const placeholder = recent.locator('[data-drop-placeholder]')
  await expect(placeholder).toBeVisible()
  await expect(placeholder).toHaveCSS('border-top-style', 'dashed')
  await expect(placeholder).toHaveCSS('height', '91px')
  await expect(recent).toHaveCSS('outline-style', 'none')
  await expect(recent).toHaveCSS('background-color', 'rgb(245, 246, 250)')
  await page.screenshot({
    path: testInfo.outputPath('queue-drop-placeholder.png'),
    fullPage: true,
  })
  await page.mouse.up()
  const returned = recent.locator(
    '[data-article-id="recent-0"]:not([data-dnd-placeholder])',
  )
  await expect(returned).toBeVisible()
  await expect(returned).toHaveAttribute('data-container-id', 'source')
  await expect(page.locator('[data-dnd-dropping]')).toHaveCount(0)
  await expect(page.locator('[data-dnd-placeholder]')).toHaveCount(0)
  await expect(page.locator('[data-drop-placeholder]')).toHaveCount(0)
})

async function beginArticleDrag(page: Page, identifier: string) {
  const row = page.locator(
    `[data-article-id="${identifier}"]:not([data-dnd-placeholder])`,
  )
  const handle = row.getByRole('button', { name: /^Move / })
  await handle.scrollIntoViewIfNeeded()
  const from = (await handle.boundingBox())!
  await page.mouse.move(from.x + 20, from.y + 10)
  await page.mouse.down()
  await page.mouse.move(from.x + 30, from.y + 10, { steps: 4 })
  await expect(row).toHaveAttribute('data-dragging', 'true')
}

test('previews empty destinations and clears the preview when dragging is cancelled', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1200 })
  await mockApi(page, {
    '/api/queue': {
      ...empty,
      article_count: 1,
      ungrouped_articles: [articles[0]],
      draft_bundles: [
        { ...populated.draft_bundles[0], articles: [], article_count: 0 },
      ],
    },
  })
  const moves: unknown[] = []
  await page.route('**/api/articles/grouping', async (route) => {
    moves.push(route.request().postDataJSON())
    await route.fulfill({ json: { status: 'moved' } })
  })
  await page.goto('/')
  const queue = page.getByRole('region', { name: 'Queue', exact: true })
  const bundle = page.getByRole('region', { name: 'Webdesign', exact: true })
  await beginArticleDrag(page, 'recent-0')
  const queueBounds = (await queue.boundingBox())!
  await page.mouse.move(queueBounds.x + 300, queueBounds.y + 100, {
    steps: 30,
  })
  await expect(queue.locator('[data-drop-placeholder]')).toBeVisible()
  await expect(queue.getByText('No articles queued.')).toHaveCount(0)
  await expect(queue).toHaveCSS('outline-style', 'none')

  const bundleBounds = (await bundle.boundingBox())!
  await page.mouse.move(bundleBounds.x + 100, bundleBounds.y + 100, {
    steps: 30,
  })
  await expect(bundle.locator('[data-drop-placeholder]')).toBeVisible()
  await expect(bundle.locator('[data-drop-placeholder]')).toHaveCSS(
    'border-top-style',
    'dashed',
  )
  await expect(bundle).toHaveCSS('outline-style', 'none')
  await expect(queue.locator('[data-drop-placeholder]')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(page.locator('[data-drop-placeholder]')).toHaveCount(0)
  await expect(queue.getByText('No articles queued.')).toBeVisible()
  expect(moves).toHaveLength(0)
})

test('inserts the dashed placeholder at the exact bundle drop position', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1920, height: 1200 })
  await mockApi(page, { '/api/queue': populated })
  const moves: unknown[] = []
  await page.route('**/api/articles/grouping', async (route) => {
    moves.push(route.request().postDataJSON())
    await route.fulfill({ json: { status: 'moved' } })
  })
  await page.goto('/')
  const bundle = page.getByRole('region', { name: 'Webdesign', exact: true })
  await beginArticleDrag(page, 'recent-0')
  const target = (await bundle
    .locator('[data-article-id="bundle-1"]')
    .boundingBox())!
  await page.mouse.move(
    target.x + target.width / 2,
    target.y + target.height / 2,
    { steps: 30 },
  )
  await expect(bundle.locator('[data-drop-placeholder]')).toBeVisible()
  const previewOrder = await bundle
    .locator('ol > li:not([data-dnd-placeholder])')
    .evaluateAll((items) =>
      items.map((item) => item.getAttribute('data-article-id') ?? 'preview'),
    )
  expect(previewOrder).toEqual(['bundle-0', 'preview', 'bundle-1', 'bundle-2'])
  await expect(bundle).toHaveCSS('outline-style', 'none')
  await page.screenshot({
    path: testInfo.outputPath('bundle-drop-placeholder.png'),
    fullPage: true,
  })
  await page.mouse.up()
  await expect
    .poll(() => moves)
    .toEqual([
      { article_ids: ['recent-0'], draft_bundle_id: 'webdesign', position: 1 },
    ])
  await expect(page.locator('[data-drop-placeholder]')).toHaveCount(0)
})

test('renames bundles from their title and sends each destination separately', async ({
  page,
}) => {
  const state = structuredClone(populated)
  const sent: string[] = []
  await mockApi(page, { '/api/queue': state })
  await page.route('**/api/draft-bundles/webdesign', async (route) => {
    const title = route.request().postDataJSON().title as string
    state.draft_bundles[0].title = title
    await route.fulfill({ json: state.draft_bundles[0] })
  })
  await page.route('**/api/send', async (route) => {
    sent.push(route.request().postDataJSON().draft_bundle_id)
    state.draft_bundles = []
    await route.fulfill({
      json: {
        status: 'sent',
        article_count: 3,
        bundle_id: 'webdesign',
        sent_at: '2026-11-19T08:00:00Z',
      },
    })
  })
  await page.route('**/api/send-individuals', async (route) => {
    sent.push('individuals')
    state.to_send_articles = []
    await route.fulfill({
      json: {
        status: 'started',
        article_count: 3,
        bundle_id: null,
        sent_at: null,
      },
    })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Rename bundle Webdesign' }).click()
  const input = page.getByRole('textbox', { name: 'Bundle title' })
  await expect(input).toBeFocused()
  await input.fill('Weekend reading')
  await input.press('Enter')
  await expect(
    page.getByRole('button', { name: 'Rename bundle Weekend reading' }),
  ).toBeFocused()
  await page.getByRole('button', { name: 'Send all', exact: true }).click()
  await expect(page.getByText('No articles queued.')).toBeVisible()
  await expect(
    page.getByRole('region', { name: 'Weekend reading' }),
  ).toBeVisible()
  expect(sent).toEqual(['individuals'])
  await page
    .getByRole('button', { name: 'Send bundle Weekend reading' })
    .click()
  await expect(page.getByText('No bundles created yet.')).toBeVisible()
  expect(sent).toEqual(['individuals', 'webdesign'])
})

test('creates and cancels a bundle with keyboard focus preserved', async ({
  page,
}) => {
  await mockApi(page, { '/api/queue': empty })
  await page.goto('/')
  await page.getByRole('button', { name: 'Create bundle' }).click()
  const title = page.getByRole('textbox', { name: 'Bundle title' })
  await expect(title).toBeFocused()
  await title.press('Escape')
  await expect(title).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Create bundle' }),
  ).toBeFocused()
  await expect(page.getByText('No bundles created yet.')).toBeVisible()
})

test('drags selected groups between Recent, a bundle and Queue in display order', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1400 })
  const state = structuredClone(populated)
  const moves: unknown[] = []
  await mockApi(page, { '/api/queue': state })
  await page.route('**/api/articles/grouping', async (route) => {
    const body = route.request().postDataJSON() as {
      article_ids: string[]
      destination?: string
      draft_bundle_id?: string
      position?: number
    }
    moves.push(body)
    const all = [
      ...state.ungrouped_articles,
      ...state.to_send_articles,
      ...state.draft_bundles.flatMap((bundle) => bundle.articles),
    ]
    const moved = body.article_ids.map((id) =>
      all.find((article) => article.identifier === id)!,
    )
    const keep = (article: (typeof articles)[number]) =>
      !body.article_ids.includes(article.identifier)
    state.ungrouped_articles = state.ungrouped_articles.filter(keep)
    state.to_send_articles = state.to_send_articles.filter(keep)
    for (const bundle of state.draft_bundles)
      bundle.articles = bundle.articles.filter(keep)
    if (body.destination === 'to_send') state.to_send_articles.push(...moved)
    else if (body.draft_bundle_id) {
      const bundle = state.draft_bundles.find(
        (bundle) => bundle.bundle_id === body.draft_bundle_id,
      )!
      bundle.articles.splice(
        body.position ?? bundle.articles.length,
        0,
        ...moved,
      )
    } else state.ungrouped_articles.push(...moved)
    for (const bundle of state.draft_bundles)
      bundle.article_count = bundle.articles.length
    await route.fulfill({ json: { status: 'moved' } })
  })
  await page.goto('/')
  const row = (id: string) =>
    page.locator(`[data-article-id="${id}"]:not([data-dnd-placeholder])`)
  const selectGroup = async () => {
    await row('recent-2')
      .getByRole('button', { name: /^Move / })
      .click({ modifiers: ['Control'] })
    await row('recent-0')
      .getByRole('button', { name: /^Move / })
      .click({ modifiers: ['Control'] })
    await expect(
      page.locator('[data-selected]:not([data-dnd-placeholder])'),
    ).toHaveCount(2)
  }
  const bundle = page.getByRole('region', { name: 'Webdesign', exact: true })
  const queue = page.getByRole('region', { name: 'Queue', exact: true })
  const recent = page.getByRole('region', {
    name: 'Recent articles',
    exact: true,
  })
  await selectGroup()
  await beginArticleDrag(page, 'recent-2')
  const target = (await row('bundle-1').boundingBox())!
  await page.mouse.move(
    target.x + target.width / 2,
    target.y + target.height / 2,
    { steps: 30 },
  )
  await expect(bundle.locator('[data-drop-placeholder]')).toHaveText(
    '2 articles',
  )
  await expect(bundle).toHaveCSS('outline-style', 'none')
  await page.mouse.up()
  await expect
    .poll(() => moves)
    .toEqual([
      {
        article_ids: ['recent-0', 'recent-2'],
        draft_bundle_id: 'webdesign',
        position: 1,
      },
    ])
  await expect(
    bundle.locator('[data-article-id="recent-2"]:not([data-dnd-placeholder])'),
  ).toBeVisible()
  await expect(page.locator('[data-drop-placeholder]')).toHaveCount(0)
  await expect(page.locator('[data-selected]')).toHaveCount(0)
  expect(
    await bundle
      .locator('ol > li:not([data-dnd-placeholder])')
      .evaluateAll((items) =>
        items.map((item) => item.getAttribute('data-article-id')),
      ),
  ).toEqual(['bundle-0', 'recent-0', 'recent-2', 'bundle-1', 'bundle-2'])

  await expect(page.locator('[data-dnd-placeholder]')).toHaveCount(0)
  await expect(page.locator('[data-dragging]')).toHaveCount(0)
  await selectGroup()
  await beginArticleDrag(page, 'recent-0')
  const queued = (await queue.boundingBox())!
  await page.mouse.move(queued.x + queued.width - 80, queued.y + 90, {
    steps: 30,
  })
  await expect(queue.locator('[data-drop-placeholder]')).toHaveText(
    '2 articles',
  )
  await page.mouse.up()
  await expect(
    queue.locator('[data-article-id="recent-2"]:not([data-dnd-placeholder])'),
  ).toBeVisible()
  await expect(page.locator('[data-drop-placeholder]')).toHaveCount(0)
  expect(moves[1]).toEqual({
    article_ids: ['recent-0', 'recent-2'],
    destination: 'to_send',
  })

  await expect(page.locator('[data-dnd-placeholder]')).toHaveCount(0)
  await expect(page.locator('[data-dragging]')).toHaveCount(0)
  await selectGroup()
  await beginArticleDrag(page, 'recent-0')
  const inbox = (await recent.boundingBox())!
  await page.mouse.move(inbox.x + inbox.width - 80, inbox.y + 90, {
    steps: 30,
  })
  await expect(recent.locator('[data-drop-placeholder]')).toHaveText(
    '2 articles',
  )
  await page.mouse.up()
  await expect(
    recent.locator('[data-article-id="recent-2"]:not([data-dnd-placeholder])'),
  ).toBeVisible()
  await expect(page.locator('[data-drop-placeholder]')).toHaveCount(0)
  expect(moves[2]).toEqual({
    article_ids: ['recent-0', 'recent-2'],
    draft_bundle_id: null,
  })
})

test('keeps selection on drag cancellation and clears it when dragging an unselected card', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1400 })
  const moves: unknown[] = []
  await mockApi(page, { '/api/queue': populated })
  await page.route('**/api/articles/grouping', async (route) => {
    moves.push(route.request().postDataJSON())
    await route.fulfill({
      status: 409,
      json: { code: 'stale_ordering', detail: 'Try again' },
    })
  })
  await page.goto('/')
  const row = (id: string) =>
    page.locator(`[data-article-id="${id}"]:not([data-dnd-placeholder])`)
  for (const id of ['recent-0', 'recent-1'])
    await row(id)
      .getByRole('button', { name: /^Move / })
      .click({ modifiers: ['Control'] })
  await beginArticleDrag(page, 'recent-0')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(page.locator('[data-drop-placeholder]')).toHaveCount(0)
  await expect(
    page.locator('[data-selected]:not([data-dnd-placeholder])'),
  ).toHaveCount(2)
  expect(moves).toEqual([])
  await expect(page.locator('[data-dnd-placeholder]')).toHaveCount(0)
  await expect(page.locator('[data-dragging]')).toHaveCount(0)

  await beginArticleDrag(page, 'recent-2')
  const queue = page.getByRole('region', { name: 'Queue', exact: true })
  const target = (await queue.boundingBox())!
  await page.mouse.move(target.x + target.width - 80, target.y + 90, {
    steps: 30,
  })
  await expect(queue.locator('[data-drop-placeholder]')).toBeVisible()
  await page.mouse.up()
  await expect(page.getByRole('alert')).toContainText('Try again')
  expect(moves).toEqual([{ article_ids: ['recent-2'], destination: 'to_send' }])
  await expect(row('recent-2')).not.toHaveAttribute('data-selected')
  await expect(row('recent-0')).not.toHaveAttribute('data-selected')
})

test('scopes selection to one bundle and supports keyboard toggling without starting a drag', async ({
  page,
}) => {
  const state = structuredClone(populated)
  state.draft_bundles.push({
    ...state.draft_bundles[0],
    bundle_id: 'second',
    title: 'Second bundle',
    article_count: 1,
    articles: [{ ...articles[0], identifier: 'second-0' }],
  })
  await mockApi(page, { '/api/queue': state })
  await page.goto('/')
  const handle = (id: string) =>
    page
      .locator(`[data-article-id="${id}"]:not([data-dnd-placeholder])`)
      .getByRole('button', { name: /^Move / })
  await handle('bundle-0').press('Control+Enter')
  await handle('bundle-1').press('Meta+Enter')
  await expect(handle('bundle-0')).toHaveAttribute(
    'aria-description',
    expect.stringMatching(/^Selected\./),
  )
  await expect(handle('bundle-1')).toHaveAttribute(
    'aria-description',
    expect.stringMatching(/^Selected\./),
  )
  await expect(page.locator('[data-dragging]')).toHaveCount(0)
  await handle('bundle-1').press('Meta+Enter')
  await expect(handle('bundle-1')).toHaveAttribute(
    'aria-description',
    expect.stringMatching(/^Not selected\./),
  )
  await handle('bundle-1').click({ modifiers: ['Meta'] })
  await expect(handle('bundle-1')).toHaveAttribute(
    'aria-description',
    expect.stringMatching(/^Selected\./),
  )
  await handle('second-0').click({ modifiers: ['Control'] })
  await expect(handle('bundle-0')).toHaveAttribute(
    'aria-description',
    expect.stringMatching(/^Not selected\./),
  )
  await expect(handle('bundle-1')).toHaveAttribute(
    'aria-description',
    expect.stringMatching(/^Not selected\./),
  )
  await expect(handle('second-0')).toHaveAttribute(
    'aria-description',
    expect.stringMatching(/^Selected\./),
  )
  await handle('recent-0').click()
  await expect(handle('recent-0')).toHaveAttribute(
    'aria-description',
    expect.stringMatching(/^Selected\./),
  )
  await expect(handle('second-0')).toHaveAttribute(
    'aria-description',
    expect.stringMatching(/^Not selected\./),
  )
})
