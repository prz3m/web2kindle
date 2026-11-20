export const globalCss = {
  extend: {
    '*': {
      '--global-color-border': 'colors.border',
      '--global-color-placeholder': 'colors.fg.subtle',
      '--global-color-selection': 'colors.colorPalette.subtle.bg',
      '--global-color-focus-ring': 'colors.colorPalette.solid.bg',
      boxSizing: 'border-box',
    },
    html: {
      colorPalette: 'gray',
      fontSize: '14px',
      fontFamily: 'w2k.base',
    },
    body: {
      background: 'w2k.surface.muted',
      color: 'w2k.text.primary',
      textStyle: 'w2k.body.small',
      margin: '0',
      minWidth: '320px',
    },
    'button, input': {
      font: 'inherit',
    },
    a: {
      color: 'w2k.text.link',
    },
  },
}
