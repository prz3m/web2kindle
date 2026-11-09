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
      fontFamily:
        'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    },
    body: {
      background: 'gray.1',
      color: 'fg.default',
      margin: '0',
      minWidth: '320px',
    },
    'button, input': {
      font: 'inherit',
    },
    a: {
      color: 'blue.9',
    },
  },
}
