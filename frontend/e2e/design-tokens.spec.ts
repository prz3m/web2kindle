import { expect, test } from '@playwright/test'
import { mockApi } from './support/mock-api'

test('button colors and typography follow the design roles', async ({
  page,
}) => {
  await mockApi(page, {
    '/api/queue': {
      article_count: 0,
      draft_bundles: [],
      ungrouped_articles: [],
    },
  })
  await page.goto('/')
  const primary = page.getByRole('button', { name: 'New bundle' })
  const secondary = page.getByRole('button', { name: 'Refresh queue' })
  const disabled = page.getByRole('button', { name: 'Send articles' })
  await expect(primary).toHaveCSS('background-color', 'rgb(37, 91, 193)')
  await expect(primary).toHaveCSS('font-size', '14px')
  await expect(primary).toHaveCSS('border-radius', '4px')
  await expect(secondary).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(disabled).toHaveCSS('background-color', 'rgb(245, 246, 250)')
  await expect(disabled).toHaveCSS('opacity', '1')
  await primary.hover()
  await expect(primary).toHaveCSS('background-color', 'rgb(21, 56, 121)')
  await page.mouse.down()
  await expect(primary).toHaveCSS('background-color', 'rgb(19, 46, 97)')
  await page.mouse.up()
  await secondary.hover()
  await expect(secondary).toHaveCSS('background-color', 'rgb(245, 246, 250)')
  await page.mouse.down()
  await expect(secondary).toHaveCSS('background-color', 'rgb(231, 232, 243)')
  await page.mouse.up()
  await disabled.hover({ force: true })
  await expect(disabled).toHaveCSS('background-color', 'rgb(245, 246, 250)')
})

test('loads the supplied Hanken Grotesk weights', async ({ page }) => {
  await mockApi(page, {
    '/api/queue': {
      article_count: 0,
      draft_bundles: [],
      ungrouped_articles: [],
    },
  })
  await page.goto('/')
  const loaded = await page.evaluate(async () => {
    const faces = await Promise.all(
      [400, 500, 600].map((weight) =>
        document.fonts.load(`${weight} 14px "Hanken Grotesk"`),
      ),
    )
    await document.fonts.ready
    return faces.map(
      (matches) =>
        matches.length > 0 && matches.every((face) => face.status === 'loaded'),
    )
  })
  expect(loaded).toEqual([true, true, true])
  await expect(page.getByRole('button', { name: 'New bundle' })).toHaveCSS(
    'font-family',
    /Hanken Grotesk/,
  )
})
