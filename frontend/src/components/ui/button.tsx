import {
  Button as ParkButton,
  type ButtonProps as ParkButtonProps,
} from './park/button'

export type ButtonProps = Omit<ParkButtonProps, 'variant'> & {
  variant?: 'primary' | 'secondary'
}

export function Button({ variant = 'secondary', ...props }: ButtonProps) {
  return (
    <ParkButton
      colorPalette="blue"
      size="md"
      variant={variant === 'primary' ? 'solid' : 'outline'}
      {...props}
    />
  )
}
