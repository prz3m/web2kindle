import { penpotTokens } from '@/theme/tokens/penpot'
import { penpotSemanticTokens } from '@/theme/semantic-tokens'
import { green } from '@/theme/colors/green'
import { red } from '@/theme/colors/red'
import { slate } from '@/theme/colors/slate'
import { blue } from '@/theme/colors/blue'
import { animationStyles } from '@/theme/animation-styles'
import { zIndex } from '@/theme/tokens/z-index'
import { shadows } from '@/theme/tokens/shadows'
import { durations } from '@/theme/tokens/durations'
import { colors } from '@/theme/tokens/colors'
import { textStyles } from '@/theme/text-styles'
import { layerStyles } from '@/theme/layer-styles'
import { keyframes } from '@/theme/keyframes'
import { globalCss } from '@/theme/global-css'
import { conditions } from '@/theme/conditions'
import { slotRecipes, recipes } from '@/theme/recipes'
import { defineConfig } from '@pandacss/dev'

export default defineConfig({
  preflight: true,
  presets: ['@pandacss/preset-panda'],
  include: ['./src/**/*.{ts,tsx}'],
  exclude: [],
  jsxFramework: 'react',
  outdir: 'styled-system',

  plugins: [
    {
      name: 'Remove Panda Preset Colors',
      hooks: {
        'preset:resolved': ({ utils, preset, name }) =>
          name === '@pandacss/preset-panda'
            ? utils.omit(preset, [
                'theme.tokens.colors',
                'theme.semanticTokens.colors',
              ])
            : preset,
      },
    },
  ],

  theme: {
    extend: {
      tokens: {
        colors: {
          ...colors,
          ...penpotTokens.colors,
        },

        spacing: penpotTokens.spacing,
        radii: penpotTokens.radii,
        borderWidths: penpotTokens.borderWidths,
        fonts: penpotTokens.fonts,
        fontSizes: penpotTokens.fontSizes,
        fontWeights: penpotTokens.fontWeights,
        durations: durations,
        zIndex: zIndex,
      },

      animationStyles: animationStyles,
      recipes: recipes,
      slotRecipes: slotRecipes,
      keyframes: keyframes,
      layerStyles: layerStyles,
      textStyles: textStyles,

      semanticTokens: {
        colors: {
          ...penpotSemanticTokens.colors,
          fg: {
            default: {
              value: {
                _light: '{colors.gray.12}',
                _dark: '{colors.gray.12}',
              },
            },

            muted: {
              value: {
                _light: '{colors.gray.11}',
                _dark: '{colors.gray.11}',
              },
            },

            subtle: {
              value: {
                _light: '{colors.gray.10}',
                _dark: '{colors.gray.10}',
              },
            },
          },

          border: {
            value: {
              _light: '{colors.gray.4}',
              _dark: '{colors.gray.4}',
            },
          },

          error: {
            value: {
              _light: '{colors.red.9}',
              _dark: '{colors.red.9}',
            },
          },

          blue: blue,
          gray: slate,
          red: red,
          green: green,
        },

        spacing: penpotSemanticTokens.spacing,
        borderWidths: penpotSemanticTokens.borderWidths,
        shadows: shadows,

        radii: {
          ...penpotSemanticTokens.radii,
          l1: {
            value: '{radii.xs}',
          },

          l2: {
            value: '{radii.sm}',
          },

          l3: {
            value: '{radii.md}',
          },
        },
      },
    },
  },

  staticCss: {
    recipes: {
      accordion: [{ size: ['md'], variant: ['plain'] }],
      alert: [
        {
          size: ['md'],
          status: ['info', 'success', 'error'],
          variant: ['subtle'],
        },
      ],
      badge: [{ size: ['sm'], variant: ['subtle'] }],
      button: [{ size: ['md'], variant: ['outline', 'solid'] }],
      card: [{ variant: ['outline'] }],
      progress: [{ shape: ['full'], size: ['sm'], variant: ['subtle'] }],
      tabs: [{ size: ['sm'], variant: ['plain'] }],
    },
  },

  globalFontface: {
    'Hanken Grotesk': [400, 500, 600].map((weight) => ({
      src: `url('/fonts/HankenGrotesk-${weight === 400 ? 'Regular' : weight === 500 ? 'Medium' : 'SemiBold'}.woff2') format('woff2')`,
      fontWeight: String(weight),
      fontStyle: 'normal',
      fontDisplay: 'swap',
    })),
  },
  globalCss: globalCss,
  conditions: conditions,
})
