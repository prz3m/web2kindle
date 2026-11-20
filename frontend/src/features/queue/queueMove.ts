import type { MoveArticlesRequest, QueueResponse } from '../../api/types'
import { compareArticles } from './groupArticles'

export const TO_SEND_CONTAINER_KEY = 'to-send'

export type MoveResult = {
  data: QueueResponse
  position?: number
}

export function moveArticleInQueue(
  data: QueueResponse,
  articleId: string,
  destinationBundleId: string | null,
  beforeArticleId?: string,
): MoveResult | undefined {
  let article = data.ungrouped_articles.find(
    (candidate) => candidate.identifier === articleId,
  )
  let sourceBundleId: string | null = null
  if (!article) {
    article = (data.to_send_articles ?? []).find(
      (candidate) => candidate.identifier === articleId,
    )
    if (article) sourceBundleId = TO_SEND_CONTAINER_KEY
  }

  if (!article) {
    for (const bundle of data.draft_bundles) {
      const index = bundle.articles.findIndex(
        (candidate) => candidate.identifier === articleId,
      )
      if (index >= 0) {
        article = bundle.articles[index]
        sourceBundleId = bundle.bundle_id
        break
      }
    }
  }

  if (!article || beforeArticleId === articleId) return undefined
  if (
    destinationBundleId === sourceBundleId &&
    (sourceBundleId === null || sourceBundleId === TO_SEND_CONTAINER_KEY)
  )
    return undefined
  if (
    destinationBundleId !== null &&
    destinationBundleId !== TO_SEND_CONTAINER_KEY &&
    !data.draft_bundles.some(
      (bundle) => bundle.bundle_id === destinationBundleId,
    )
  ) {
    return undefined
  }

  const bundlesWithoutArticle = data.draft_bundles.map((bundle) => {
    const articles = bundle.articles.filter(
      (candidate) => candidate.identifier !== articleId,
    )
    return articles.length === bundle.articles.length
      ? bundle
      : { ...bundle, articles, article_count: articles.length }
  })
  const ungroupedWithoutArticle = data.ungrouped_articles.filter(
    (candidate) => candidate.identifier !== articleId,
  )

  const toSendWithoutArticle = (data.to_send_articles ?? []).filter(
    (candidate) => candidate.identifier !== articleId,
  )

  if (
    destinationBundleId === null ||
    destinationBundleId === TO_SEND_CONTAINER_KEY
  ) {
    return {
      data: {
        ...data,
        draft_bundles: bundlesWithoutArticle,
        ungrouped_articles:
          destinationBundleId === null
            ? [
                ...ungroupedWithoutArticle,
                { ...article, queued_for_send_at: null, send_error: null },
              ].sort(compareArticles)
            : ungroupedWithoutArticle,
        to_send_articles:
          destinationBundleId === TO_SEND_CONTAINER_KEY
            ? [
                ...toSendWithoutArticle,
                {
                  ...article,
                  queued_for_send_at: new Date().toISOString(),
                  send_error: null,
                },
              ]
            : toSendWithoutArticle,
      },
    }
  }

  let position = 0
  const draftBundles = bundlesWithoutArticle.map((bundle) => {
    if (bundle.bundle_id !== destinationBundleId) return bundle
    const requestedPosition = beforeArticleId
      ? bundle.articles.findIndex(
          (candidate) => candidate.identifier === beforeArticleId,
        )
      : bundle.articles.length
    position =
      requestedPosition < 0 ? bundle.articles.length : requestedPosition
    const articles = [...bundle.articles]
    articles.splice(position, 0, {
      ...article,
      queued_for_send_at: null,
      send_error: null,
    })
    return { ...bundle, articles, article_count: articles.length }
  })

  const unchangedSourceOrder =
    sourceBundleId === destinationBundleId &&
    draftBundles
      .find((bundle) => bundle.bundle_id === destinationBundleId)
      ?.articles.every(
        (candidate, index) =>
          candidate.identifier ===
          data.draft_bundles.find(
            (bundle) => bundle.bundle_id === destinationBundleId,
          )?.articles[index]?.identifier,
      )
  if (unchangedSourceOrder) return undefined

  return {
    data: {
      ...data,
      draft_bundles: draftBundles,
      to_send_articles: toSendWithoutArticle,
      ungrouped_articles: ungroupedWithoutArticle,
    },
    position,
  }
}

export async function persistArticleMove(
  data: QueueResponse,
  articleId: string,
  destinationBundleId: string | null,
  beforeArticleId: string | undefined,
  update: (data: QueueResponse) => void,
  persist: (request: MoveArticlesRequest) => Promise<unknown>,
  reload: () => Promise<void>,
): Promise<boolean> {
  const move = moveArticleInQueue(
    data,
    articleId,
    destinationBundleId,
    beforeArticleId,
  )
  if (!move) return false

  update(move.data)
  try {
    await persist({
      article_ids: [articleId],
      ...(destinationBundleId === TO_SEND_CONTAINER_KEY
        ? { destination: 'to_send' as const }
        : { draft_bundle_id: destinationBundleId }),
      ...(destinationBundleId !== null ? { position: move.position } : {}),
    })
    await reload()
    return true
  } catch (error) {
    update(data)
    throw error
  }
}
