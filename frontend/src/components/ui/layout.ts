import { css } from 'styled-system/css'

export const panelHeader = css({
  alignItems: 'center',
  bg: 'w2k.surface.default',
  borderColor: 'w2k.border.default',
  borderRadius: 'w2k.md',
  borderWidth: '1px',
  display: 'flex',
  gap: '3.5',
  justifyContent: 'space-between',
  mb: '3',
  px: '4',
  py: '3',
  '@media (max-width: 680px)': {
    alignItems: 'stretch',
    flexDirection: 'column',
  },
})

export const panelHeading = css({
  alignItems: 'center',
  display: 'flex',
  gap: '3',
})

export const panelIcon = css({
  alignItems: 'center',
  bg: 'w2k.surface.accent',
  borderColor: 'w2k.border.default',
  borderRadius: 'w2k.md',
  borderWidth: '1px',
  color: 'w2k.icon.secondary',
  display: 'inline-flex',
  flexShrink: '0',
  h: '10',
  justifyContent: 'center',
  w: '10',
})

export const panelTitle = css({
  color: 'w2k.text.heading',
  textStyle: 'w2k.heading.section',
  margin: '0',
})

export const meta = css({
  color: 'w2k.text.secondary',
  textStyle: 'w2k.meta',
})

export const stack = css({
  display: 'grid',
  gap: '3',
})

export const toolbar = css({
  alignItems: 'center',
  display: 'flex',
  gap: '2.5',
  justifyContent: 'flex-end',
  '@media (max-width: 680px)': {
    justifyContent: 'stretch',
    '& > *': {
      flex: '1',
    },
  },
})

export const disclosureTrigger = css({
  bg: 'w2k.surface.subtle',
  borderBottomColor: 'transparent',
  borderBottomWidth: '1px',
  borderRadius: '0',
  transitionDuration: 'fast',
  transitionProperty: 'background-color, border-color, color',
  _hover: {
    bg: 'w2k.surface.muted',
  },
  '&[data-state=open]': {
    bg: 'w2k.surface.subtle',
    borderBottomColor: 'w2k.border.default',
  },
})

export const disclosureLabel = css({
  alignItems: 'center',
  color: 'w2k.text.heading',
  display: 'inline-flex',
  textStyle: 'w2k.label',
  gap: '2.5',
})

export const disclosureIndicator = css({
  alignItems: 'center',
  bg: 'w2k.surface.accent',
  borderColor: 'w2k.border.default',
  borderRadius: 'w2k.sm',
  borderWidth: '1px',
  color: 'w2k.icon.secondary',
  display: 'inline-flex',
  flexShrink: '0',
  h: '6',
  justifyContent: 'center',
  w: '6',
  '& svg': {
    h: '3.5',
    w: '3.5',
  },
})
