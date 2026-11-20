import { QueryClientProvider } from '@tanstack/react-query'
import {
  render as testingRender,
  type RenderOptions,
} from '@testing-library/react'
import type { ReactElement } from 'react'
import { createQueryClient } from '../src/queryClient'

export function render(ui: ReactElement, options?: RenderOptions) {
  const client = createQueryClient()
  return testingRender(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
    options,
  )
}
