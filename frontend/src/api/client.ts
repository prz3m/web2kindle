import type {
  BundleOrderRequest,
  CreateDraftBundleRequest,
  DeleteEmptyDraftBundlesResult,
  DraftBundleSummary,
  HistoryResponse,
  MoveArticlesRequest,
  QueueResponse,
  SendRequest,
  SendResult,
  SendStatusResponse,
} from './types'
import { ApiError } from './types'

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, {
      headers: { Accept: 'application/json', ...init.headers },
      ...init,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error
    }
    throw new ApiError(0, 'Unable to reach web2kindle')
  }

  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    const problem = body?.detail?.code ? body.detail : body
    throw new ApiError(
      response.status,
      problem?.detail ?? response.statusText,
      problem,
    )
  }
  return response.json() as Promise<T>
}

function jsonInit(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
}

export const apiClient = {
  queue: (signal?: AbortSignal) =>
    request<QueueResponse>('/api/queue', { signal }),
  history: (signal?: AbortSignal) =>
    request<HistoryResponse>('/api/history', { signal }),
  sendStatus: (signal?: AbortSignal) =>
    request<SendStatusResponse>('/api/send-status', { signal }),
  sendIndividuals: () =>
    request<SendResult>('/api/send-individuals', { method: 'POST' }),
  send: (target: SendRequest, signal?: AbortSignal) =>
    request<SendResult>('/api/send', { ...jsonInit('POST', target), signal }),
  createDraftBundle: (body: CreateDraftBundleRequest, signal?: AbortSignal) =>
    request<DraftBundleSummary>('/api/draft-bundles', {
      ...jsonInit('POST', body),
      signal,
    }),
  renameDraftBundle: (
    bundleId: string,
    title: string | null,
    signal?: AbortSignal,
  ) =>
    request<DraftBundleSummary>(`/api/draft-bundles/${bundleId}`, {
      ...jsonInit('PATCH', { title }),
      signal,
    }),
  deleteArticle: (identifier: string) =>
    request<{ status: string }>(
      `/api/articles/${encodeURIComponent(identifier)}`,
      { method: 'DELETE' },
    ),
  deleteDraftBundle: (bundleId: string, signal?: AbortSignal) =>
    request<{ status: string }>(`/api/draft-bundles/${bundleId}`, {
      method: 'DELETE',
      signal,
    }),
  deleteEmptyDraftBundles: (signal?: AbortSignal) =>
    request<DeleteEmptyDraftBundlesResult>('/api/draft-bundles/empty', {
      method: 'DELETE',
      signal,
    }),
  moveArticles: (body: MoveArticlesRequest, signal?: AbortSignal) =>
    request<unknown>('/api/articles/grouping', {
      ...jsonInit('PATCH', body),
      signal,
    }),
  reorderBundle: (
    bundleId: string,
    body: BundleOrderRequest,
    signal?: AbortSignal,
  ) =>
    request<DraftBundleSummary>(`/api/draft-bundles/${bundleId}/order`, {
      ...jsonInit('PUT', body),
      signal,
    }),
}
