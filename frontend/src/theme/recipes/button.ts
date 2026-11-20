import { defineRecipe } from '@pandacss/dev'

export const button = defineRecipe({
  className: 'button',
  jsx: ['Button', 'IconButton', 'CloseButton', 'ButtonGroup'],
  base: {
    alignItems: 'center',
    appearance: 'none',
    boxShadow: 'none',
    borderRadius: 'w2k.sm',
    cursor: 'pointer',
    display: 'inline-flex',
    flexShrink: '0',
    fontWeight: 'semibold',
    gap: '2',
    isolation: 'isolate',
    justifyContent: 'center',
    outline: '0',
    position: 'relative',
    transition: 'colors',
    transitionProperty: 'background-color, border-color, color',
    userSelect: 'none',
    verticalAlign: 'middle',
    whiteSpace: 'nowrap',
    _icon: {
      flexShrink: '0',
    },
    _disabled: { cursor: 'not-allowed', opacity: 1, filter: 'none' },
    _hover: { boxShadow: 'none' },
    _active: { boxShadow: 'none' },
    _focusVisible: {
      outline: '2px solid',
      outlineColor: 'w2k.button.focus.ring',
      outlineOffset: '2px',
      boxShadow: '0 0 0 4px var(--colors-w2k-text-heading)',
    },
  },
  defaultVariants: {
    variant: 'solid',
    size: 'md',
  },
  variants: {
    variant: {
      solid: {
        bg: 'w2k.action.primary',
        color: 'w2k.text.inverse',
        _hover: { bg: 'w2k.button.primary.hover' },
        _active: { bg: 'w2k.button.primary.pressed' },
        _disabled: {
          bg: 'w2k.button.disabled.background',
          color: 'w2k.button.disabled.text',
          opacity: 1,
          filter: 'none',
        },
        '&[data-loading]': {
          bg: 'w2k.action.primary',
          color: 'w2k.text.inverse',
        },
      },
      surface: {
        bg: 'colorPalette.surface.bg',
        borderWidth: '1px',
        borderColor: 'colorPalette.surface.border',
        color: 'colorPalette.surface.fg',
        _hover: {
          borderColor: 'colorPalette.surface.border.hover',
        },
        _active: {
          bg: 'colorPalette.surface.bg.active',
        },
        _on: {
          bg: 'colorPalette.surface.bg.active',
        },
      },
      subtle: {
        bg: 'colorPalette.subtle.bg',
        color: 'colorPalette.subtle.fg',
        _hover: {
          bg: 'colorPalette.subtle.bg.hover',
        },
        _active: {
          bg: 'colorPalette.subtle.bg.active',
        },
        _on: {
          bg: 'colorPalette.subtle.bg.active',
        },
      },
      outline: {
        bg: 'w2k.surface.default',
        borderWidth: 'w2k.default',
        borderColor: 'w2k.border.default',
        color: 'w2k.text.primary',
        _hover: { bg: 'w2k.button.secondary.hover' },
        _active: { bg: 'w2k.button.secondary.pressed' },
        _disabled: {
          bg: 'w2k.button.disabled.background',
          color: 'w2k.button.disabled.text',
          borderColor: 'w2k.border.default',
          opacity: 1,
          filter: 'none',
        },
        '&[data-loading]': {
          bg: 'w2k.surface.default',
          color: 'w2k.text.primary',
        },
      },
      plain: {
        color: 'colorPalette.plain.fg',
        _hover: {
          bg: 'colorPalette.plain.bg.hover',
        },
        _active: {
          bg: 'colorPalette.plain.bg.active',
        },
        _on: {
          bg: 'colorPalette.plain.bg.active',
        },
      },
    },
    size: {
      '2xs': {
        h: '6',
        minW: '6',
        textStyle: 'xs',
        px: '2',
        _icon: { boxSize: '3.5' },
      },
      xs: {
        h: '8',
        minW: '8',
        textStyle: 'sm',
        px: '2.5',
        _icon: { boxSize: '4' },
      },
      sm: {
        h: '9',
        minW: '9',
        textStyle: 'sm',
        px: '3',
        _icon: { boxSize: '4' },
      },
      md: {
        h: '32px',
        minW: '32px',
        textStyle: 'w2k.button',
        px: 'w2k.16',
        _icon: { boxSize: '5' },
      },
      lg: {
        h: '11',
        minW: '11',
        textStyle: 'md',
        px: '4',
        _icon: { boxSize: '5' },
      },
      xl: {
        h: '12',
        minW: '12',
        textStyle: 'md',
        px: '4.5',
        _icon: { boxSize: '5.5' },
      },
      '2xl': {
        h: '16',
        minW: '16',
        textStyle: 'xl',
        px: '6',
        _icon: { boxSize: '6' },
      },
    },
  },
})
