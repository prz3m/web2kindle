import { css } from 'styled-system/css'

export const panelHeader = css({
  alignItems: 'center',
  bg: 'white',
  borderColor: 'gray.4',
  borderRadius: 'l3',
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
  bg: 'blue.a3',
  borderColor: 'blue.a4',
  borderRadius: 'l3',
  borderWidth: '1px',
  color: 'blue.10',
  display: 'inline-flex',
  flexShrink: '0',
  h: '10',
  justifyContent: 'center',
  w: '10',
})

export const panelTitle = css({
  color: 'gray.12',
  fontSize: '1.125rem',
  fontWeight: 'bold',
  letterSpacing: '-0.02em',
  lineHeight: '1.2',
  margin: '0',
})

export const meta = css({
  color: 'gray.11',
  textStyle: 'sm',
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
  bg: 'gray.2',
  borderBottomColor: 'transparent',
  borderBottomWidth: '1px',
  borderRadius: '0',
  transitionDuration: 'fast',
  transitionProperty: 'background-color, border-color, color',
  _hover: {
    bg: 'blue.a2',
  },
  '&[data-state=open]': {
    bg: 'gray.2',
    borderBottomColor: 'gray.4',
  },
})

export const disclosureLabel = css({
  alignItems: 'center',
  color: 'gray.12',
  display: 'inline-flex',
  fontSize: 'sm',
  fontWeight: 'bold',
  gap: '2.5',
  letterSpacing: '-0.01em',
})

export const disclosureIndicator = css({
  alignItems: 'center',
  bg: 'blue.a3',
  borderColor: 'blue.a4',
  borderRadius: 'l2',
  borderWidth: '1px',
  color: 'blue.10',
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
