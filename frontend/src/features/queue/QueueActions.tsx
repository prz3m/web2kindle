import { createContext } from 'react'
import type { DraftBundleSummary } from '../../api/types'

export const QueueActions = createContext<{
  bundles: DraftBundleSummary[]
  remove: (articleId: string) => void
  disabled: boolean
  move: (articleId: string, destination: string | null) => void
} | null>(null)
