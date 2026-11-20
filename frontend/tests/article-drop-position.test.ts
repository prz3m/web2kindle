import { expect, it } from 'vitest'
import type { ArticleSummary } from '../src/api/types'
import { articleDropPosition } from '../src/features/queue/articleDropPosition'
import type { ArticleDragData } from '../src/features/queue/DraggableArticleRow'

function article(identifier: string, day: number): ArticleSummary {
  return {
    identifier,
    title: identifier,
    language: 'en',
    source_url: 'https://example.com',
    source_host: 'example.com',
    captured_at: `2026-11-${day}T08:00:00Z`,
  }
}
const newest = article('newest', 19)
const oldest = article('oldest', 17)
const moving = article('moving', 18)
const source: ArticleDragData = {
  kind: 'article',
  articleId: moving.identifier,
  article: moving,
  containerId: 'reading',
}

it('previews the inbox position in capture-date order', () => {
  expect(
    articleDropPosition([newest, oldest], null, source, {
      kind: 'source',
      containerId: null,
    }),
  ).toEqual({
    kind: 'position',
    containerId: null,
    beforeArticleId: oldest.identifier,
  })
})

it('uses the newest selected card to preview a group returning to Recent articles', () => {
  expect(
    articleDropPosition(
      [moving, oldest],
      null,
      {
        ...source,
        article: oldest,
        previewArticle: newest,
        articleIds: ['newest', 'oldest'],
      },
      { kind: 'source', containerId: null },
    ),
  ).toEqual({
    kind: 'position',
    containerId: null,
    beforeArticleId: moving.identifier,
  })
})

it('previews individual delivery at the end of its queue', () => {
  expect(
    articleDropPosition([newest], 'to-send', source, {
      kind: 'position',
      containerId: 'to-send',
      beforeArticleId: newest.identifier,
    }),
  ).toEqual({
    kind: 'position',
    containerId: 'to-send',
    beforeArticleId: undefined,
  })
})

it('previews insertion before the target bundle article, including empty bundles', () => {
  expect(
    articleDropPosition([newest, oldest], 'research', source, {
      kind: 'position',
      containerId: 'research',
      beforeArticleId: oldest.identifier,
    }),
  ).toEqual({
    kind: 'position',
    containerId: 'research',
    beforeArticleId: oldest.identifier,
  })
  expect(
    articleDropPosition([], 'research', source, {
      kind: 'position',
      containerId: 'research',
    }),
  ).toEqual({
    kind: 'position',
    containerId: 'research',
    beforeArticleId: undefined,
  })
})

it('does not show a preview for unchanged positions or unrelated destinations', () => {
  expect(
    articleDropPosition([newest, moving, oldest], 'reading', source, {
      kind: 'position',
      containerId: 'reading',
      beforeArticleId: oldest.identifier,
    }),
  ).toBeUndefined()
  expect(
    articleDropPosition(
      [moving],
      null,
      { ...source, containerId: null },
      { kind: 'source', containerId: null },
    ),
  ).toBeUndefined()
  expect(
    articleDropPosition([], 'reading', source, {
      kind: 'position',
      containerId: 'research',
    }),
  ).toBeUndefined()
  expect(articleDropPosition([], 'reading', source)).toBeUndefined()
})

it('normalizes group insertion past selected targets and suppresses group no-ops', () => {
  const group = { ...source, articleIds: ['newest', 'moving'] }
  expect(
    articleDropPosition([newest, moving, oldest], 'reading', group, {
      kind: 'position',
      containerId: 'reading',
      beforeArticleId: moving.identifier,
    }),
  ).toBeUndefined()
  expect(
    articleDropPosition([newest, oldest, moving], 'reading', group, {
      kind: 'position',
      containerId: 'reading',
      beforeArticleId: moving.identifier,
    }),
  ).toEqual({
    kind: 'position',
    containerId: 'reading',
    beforeArticleId: undefined,
  })
})
