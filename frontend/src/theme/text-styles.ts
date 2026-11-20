import { defineTextStyles } from '@pandacss/dev'

const penpotTextStyles = {
  w2k: {
    heading: {
      section: {
        value: {
          fontFamily: 'w2k.base',
          fontSize: 'w2k.20',
          fontWeight: 'w2k.500',
          lineHeight: '1.2',
          textTransform: 'none',
          textDecoration: 'none',
        },
      },
    },
    title: {
      card: {
        value: {
          fontFamily: 'w2k.base',
          fontSize: 'w2k.16',
          fontWeight: 'w2k.600',
          lineHeight: '1.25',
          textTransform: 'none',
          textDecoration: 'none',
        },
      },
    },
    navigation: {
      value: {
        fontFamily: 'w2k.base',
        fontSize: 'w2k.16',
        fontWeight: 'w2k.500',

        lineHeight: '1.5',
        textTransform: 'none',
        textDecoration: 'none',
      },
    },
    button: {
      value: {
        fontFamily: 'w2k.base',
        fontSize: 'w2k.14',
        fontWeight: 'w2k.600',

        lineHeight: '1.4285714285714286',
        textTransform: 'none',
        textDecoration: 'none',
      },
    },
    body: {
      small: {
        value: {
          fontFamily: 'w2k.base',
          fontSize: 'w2k.14',
          fontWeight: 'w2k.400',

          lineHeight: '1.4285714285714286',
          textTransform: 'none',
          textDecoration: 'none',
        },
      },
    },
    meta: {
      value: {
        fontFamily: 'w2k.base',
        fontSize: 'w2k.13',
        fontWeight: 'w2k.500',

        lineHeight: '1.5',
        textTransform: 'none',
        textDecoration: 'none',
      },
    },
    caption: {
      value: {
        fontFamily: 'w2k.base',
        fontSize: 'w2k.12',
        fontWeight: 'w2k.400',

        lineHeight: '1.3333333333333333',
        textTransform: 'none',
        textDecoration: 'none',
      },
    },
    status: {
      value: {
        fontFamily: 'w2k.base',
        fontSize: 'w2k.12',
        fontWeight: 'w2k.500',
        lineHeight: '1.5',
        textTransform: 'none',
        textDecoration: 'none',
      },
    },
    tight: {
      body: {
        value: {
          fontFamily: 'w2k.base',
          fontSize: 'w2k.14',
          fontWeight: 'w2k.400',
          lineHeight: '1.4285714285714286',
          textTransform: 'none',
          textDecoration: 'none',
        },
      },
      caption: {
        value: {
          fontFamily: 'w2k.base',
          fontSize: 'w2k.12',
          fontWeight: 'w2k.400',
          lineHeight: '1.3333333333333333',
          textTransform: 'none',
          textDecoration: 'none',
        },
      },
      'card-title': {
        value: {
          fontFamily: 'w2k.base',
          fontSize: 'w2k.16',
          fontWeight: 'w2k.600',
          lineHeight: '1.25',
          textTransform: 'none',
          textDecoration: 'none',
        },
      },
    },
    brand: {
      value: {
        fontFamily: 'w2k.base',
        fontSize: 'w2k.28',
        fontWeight: 'w2k.600',
        lineHeight: '1.2857142857142858',
        textTransform: 'none',
        textDecoration: 'none',
      },
    },
    progress: {
      value: {
        fontFamily: 'w2k.base',
        fontSize: 'w2k.14',
        fontWeight: 'w2k.500',
        lineHeight: '1.2',
        textTransform: 'none',
        textDecoration: 'none',
      },
    },
    label: {
      value: {
        fontFamily: 'w2k.base',
        fontSize: 'w2k.14',
        fontWeight: 'w2k.500',
        lineHeight: '1.5',
        textTransform: 'none',
        textDecoration: 'none',
      },
    },
    symbol: {
      value: {
        fontFamily: 'w2k.source-sans',
        fontSize: 'w2k.14',
        fontWeight: 'w2k.400',
        lineHeight: '1.2',
        textTransform: 'none',
        textDecoration: 'none',
      },
    },
  },
}

export const textStyles = defineTextStyles({
  ...penpotTextStyles,
  xs: { value: { fontSize: 'xs', lineHeight: '1.125rem' } },
  sm: { value: { fontSize: 'sm', lineHeight: '1.25rem' } },
  md: { value: { fontSize: 'md', lineHeight: '1.5rem' } },
  lg: { value: { fontSize: 'lg', lineHeight: '1.75rem' } },
  xl: { value: { fontSize: 'xl', lineHeight: '1.875rem' } },
  '2xl': { value: { fontSize: '2xl', lineHeight: '2rem' } },
  '3xl': { value: { fontSize: '3xl', lineHeight: '2.375rem' } },
  '4xl': { value: { fontSize: '4xl', lineHeight: '2.75rem' } },
  '5xl': { value: { fontSize: '5xl', lineHeight: '3.75rem' } },
  '6xl': { value: { fontSize: '6xl', lineHeight: '4.5rem' } },
  '7xl': { value: { fontSize: '7xl', lineHeight: '5.75rem' } },

  label: {
    value: { fontSize: 'sm', lineHeight: '1.25rem', fontWeight: 'medium' },
  },
})
