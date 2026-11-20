import type { PropsWithChildren } from 'react'
import { Root as CardRoot } from './park/card'

export * from './park/accordion'

export function DisclosureCard({ children }: PropsWithChildren) {
  return (
    <CardRoot
      borderColor="w2k.border.default"
      transitionDuration="normal"
      transitionProperty="border-color"
      variant="outline"
      _hover={{
        borderColor: 'w2k.border.default',
      }}
    >
      {children}
    </CardRoot>
  )
}
