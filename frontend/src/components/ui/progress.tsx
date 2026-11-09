import * as ParkProgress from './park/progress'

export function Progress({ label }: { label: string }) {
  return (
    <ParkProgress.Root
      colorPalette="blue"
      shape="full"
      size="sm"
      value={null}
      variant="subtle"
      w="full"
    >
      <ParkProgress.Track aria-label={label}>
        <ParkProgress.Range />
      </ParkProgress.Track>
    </ParkProgress.Root>
  )
}
