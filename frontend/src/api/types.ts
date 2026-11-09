export type ArticleSummary = {
  identifier: string
  title: string
  language: string
  source_url: string
  source_host: string | null
  captured_at: string
  queued_for_send_at?: string | null
  sending_at?: string | null
  send_error?: string | null
}

export type DraftBundleSummary = {
  bundle_id: string
  title: string | null
  created_at: string
  article_count: number
  articles: ArticleSummary[]
}

export type QueueResponse = {
  article_count: number
  draft_bundles: DraftBundleSummary[]
  ungrouped_articles: ArticleSummary[]
  to_send_articles: ArticleSummary[]
  delivery_articles?: ArticleSummary[]
}

export type SentBundle = {
  bundle_id: string
  sent_at: string
  title: string | null
  article_count: number
  articles: ArticleSummary[]
}

export type HistoryResponse = {
  bundles: SentBundle[]
}

export type SendStatusResponse = {
  status: 'idle' | 'sending'
  pending_individual_sends?: number
  next_send_at?: string | null
}

export type SendResult = {
  status: 'sent' | 'empty' | 'queued' | 'started'
  article_count: number
  bundle_id: string | null
  sent_at: string | null
  title: string | null
}

export type Problem = {
  code:
    | 'send_in_progress'
    | 'send_failed'
    | 'send_cooldown'
    | 'send_rate_limited'
    | 'article_content_missing'
    | 'draft_bundle_missing'
    | 'article_not_pending'
    | 'stale_ordering'
    | 'invalid_send_target'
    | 'invalid_draft_bundle'
  detail: string
}

export type SendRequest = {
  article_id?: string
  draft_bundle_id?: string
}

export type CreateDraftBundleRequest = {
  title?: string
  article_ids: string[]
}

export type DeleteEmptyDraftBundlesResult = {
  deleted_bundle_ids: string[]
}

export type MoveArticlesRequest = {
  destination?: 'inbox' | 'to_send' | 'bundle'
  article_ids: string[]
  draft_bundle_id?: string | null
  position?: number
}

export type BundleOrderRequest = {
  article_ids: string[]
}

export class ApiError extends Error {
  status: number
  problem?: Problem

  constructor(status: number, message: string, problem?: Problem) {
    super(message)
    this.status = status
    this.problem = problem
  }
}
