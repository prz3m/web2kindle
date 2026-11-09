import type { PropsWithChildren } from 'react'
import { Badge as ParkBadge } from './park/badge'

export function Badge({ children }: PropsWithChildren) {
  return (
    <ParkBadge
      asChild
      borderRadius="full"
      colorPalette="blue"
      fontWeight="bold"
      justifyContent="center"
      minW="5"
      size="sm"
      variant="subtle"
    >
      <span>{children}</span>
    </ParkBadge>
  )
}
