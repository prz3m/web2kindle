import type { PropsWithChildren } from 'react'
import { Root as CardRoot } from './park/card'

export * from './park/accordion'

export function DisclosureCard({ children }: PropsWithChildren) {
  return (
    <CardRoot
      borderColor="gray.5"
      transitionDuration="normal"
      transitionProperty="border-color"
      variant="outline"
      _hover={{
        borderColor: 'blue.a6',
      }}
    >
      {children}
    </CardRoot>
  )
}
