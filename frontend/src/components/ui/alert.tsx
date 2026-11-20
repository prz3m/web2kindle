import type { PropsWithChildren } from 'react'
import * as ParkAlert from './park/alert'

type AlertStatus = 'info' | 'warning' | 'success' | 'error' | 'neutral'

export function Alert({
  children,
  status = 'info',
}: PropsWithChildren<{ status?: AlertStatus }>) {
  return (
    <ParkAlert.Root
      role={status === 'error' ? 'alert' : 'status'}
      size="md"
      status={status}
      variant="subtle"
    >
      <ParkAlert.Content>
        <ParkAlert.Description>{children}</ParkAlert.Description>
      </ParkAlert.Content>
    </ParkAlert.Root>
  )
}
