import type { MoveArticlesRequest, QueueResponse } from '../../api/types'
import { compareArticles } from './groupArticles'
import { TO_SEND_CONTAINER_KEY } from './queueMove'

export function queueContainers(data?: QueueResponse) {
  return [
    {
      id: null,
      articles: [...(data?.ungrouped_articles ?? [])].sort((a, b) =>
        compareArticles(b, a),
      ),
    },
    { id: TO_SEND_CONTAINER_KEY, articles: data?.to_send_articles ?? [] },
    ...(data?.draft_bundles ?? []).map((bundle) => ({
      id: bundle.bundle_id,
      articles: bundle.articles,
    })),
  ]
}

export function moveArticlesInQueue(
  data: QueueResponse,
  ids: string[],
  destination: string | null,
  beforeId?: string,
) {
  const containers = queueContainers(data)
  const source = containers.find((container) =>
    container.articles.some((article) => article.identifier === ids[0]),
  )
  const target = containers.find((container) => container.id === destination)
  const selected = new Set(ids)
  const moving =
    source?.articles.filter((article) => selected.has(article.identifier)) ?? []
  if (
    !source ||
    !target ||
    !moving.length ||
    moving.length !== selected.size ||
    moving.some((article) => article.sending_at)
  )
    return
  if (
    source.id === destination &&
    (destination === null || destination === TO_SEND_CONTAINER_KEY)
  )
    return

  // A target inside the group means insert before the next card outside it.
  const beforeIndex =
    destination === null || destination === TO_SEND_CONTAINER_KEY
      ? -1
      : target.articles.findIndex((article) => article.identifier === beforeId)
  const anchor =
    beforeIndex < 0
      ? undefined
      : target.articles
          .slice(beforeIndex)
          .find((article) => !selected.has(article.identifier))
  const remaining = target.articles.filter(
    (article) => !selected.has(article.identifier),
  )
  const position = anchor
    ? remaining.findIndex((article) => article.identifier === anchor.identifier)
    : remaining.length
  const inserted = [...remaining]
  inserted.splice(
    position,
    0,
    ...moving.map((article) => ({
      ...article,
      queued_for_send_at:
        destination === TO_SEND_CONTAINER_KEY ? new Date().toISOString() : null,
      send_error: null,
    })),
  )
  if (
    source.id === destination &&
    inserted.every(
      (article, index) =>
        article.identifier === target.articles[index]?.identifier,
    )
  )
    return
  const withoutSelected = (articles: typeof moving) =>
    articles.filter((article) => !selected.has(article.identifier))
  const result: QueueResponse = {
    ...data,
    ungrouped_articles:
      destination === null
        ? inserted.sort(compareArticles)
        : withoutSelected(data.ungrouped_articles),
    to_send_articles:
      destination === TO_SEND_CONTAINER_KEY
        ? inserted
        : withoutSelected(data.to_send_articles ?? []),
    draft_bundles: data.draft_bundles.map((bundle) => {
      const articles =
        bundle.bundle_id === destination
          ? inserted
          : withoutSelected(bundle.articles)
      return { ...bundle, articles, article_count: articles.length }
    }),
  }
  const request: MoveArticlesRequest = {
    article_ids: moving.map((article) => article.identifier),
    ...(destination === TO_SEND_CONTAINER_KEY
      ? { destination: 'to_send' }
      : { draft_bundle_id: destination }),
    ...(destination !== null && destination !== TO_SEND_CONTAINER_KEY
      ? { position }
      : {}),
  }
  return { data: result, request }
}

export async function persistArticlesMove(
  data: QueueResponse,
  ids: string[],
  destination: string | null,
  beforeId: string | undefined,
  update: (data: QueueResponse) => void,
  persist: (request: MoveArticlesRequest) => Promise<unknown>,
  reload: () => Promise<void>,
) {
  const move = moveArticlesInQueue(data, ids, destination, beforeId)
  if (!move) return false
  update(move.data)
  try {
    await persist(move.request)
  } catch (error) {
    update(data)
    throw error
  }
  // Once persisted, a refresh failure must not roll back a successful move.
  await reload()
  return true
}
