import type { PropsWithChildren } from 'react'
import { Badge as ParkBadge } from './park/badge'

export function Badge({ children }: PropsWithChildren) {
  return (
    <ParkBadge
      asChild
      borderRadius="w2k.pill"
      bg="w2k.surface.accent"
      color="w2k.text.primary"
      textStyle="w2k.status"
      justifyContent="center"
      minW="5"
      size="sm"
      variant="subtle"
    >
      <span>{children}</span>
    </ParkBadge>
  )
}
