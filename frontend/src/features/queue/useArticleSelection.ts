import { createContext, useReducer } from 'react'
import type { QueueResponse } from '../../api/types'
import { queueContainers } from './moveArticles'

type Selection = { containerId: string | null; ids: string[] }
type SelectionAction =
  | { type: 'clear' }
  | { type: 'select'; containerId: string | null; id: string; toggle: boolean }

export function selectionReducer(
  state: Selection,
  action: SelectionAction,
): Selection {
  if (action.type === 'clear') return { containerId: null, ids: [] }
  if (!action.toggle || action.containerId !== state.containerId)
    return { containerId: action.containerId, ids: [action.id] }
  return {
    containerId: action.containerId,
    ids: state.ids.includes(action.id)
      ? state.ids.filter((id) => id !== action.id)
      : [...state.ids, action.id],
  }
}

export function useArticleSelection(data?: QueueResponse) {
  const [state, dispatch] = useReducer(selectionReducer, {
    containerId: null,
    ids: [],
  })
  const articles =
    queueContainers(data)
      .find((container) => container.id === state.containerId)
      ?.articles.filter(
        (article) =>
          !article.sending_at && state.ids.includes(article.identifier),
      ) ?? []
  const ids = articles.map((article) => article.identifier)
  return {
    containerId: state.containerId,
    ids,
    articles,
    select: (containerId: string | null, id: string, toggle: boolean) =>
      dispatch({ type: 'select', containerId, id, toggle }),
    clear: () => dispatch({ type: 'clear' }),
    movingIds: (id: string) => (ids.includes(id) ? ids : [id]),
  }
}

export const ArticleSelection = createContext<ReturnType<
  typeof useArticleSelection
> | null>(null)
