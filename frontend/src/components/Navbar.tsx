import { css } from 'styled-system/css'
import { Link, useLocation } from 'wouter'

export function Navbar() {
  const [location] = useLocation()

  return (
    <header className={masthead}>
      <div className={inner}>
        <Link className={brand} href="/">
          web<span className={brandAccent}>2</span>kindle
        </Link>
        <nav className={navigation} aria-label="Queue views">
          <Link
            className={navLink}
            href="/"
            aria-current={location === '/' ? 'page' : undefined}
          >
            Queue
          </Link>
          <Link
            className={navLink}
            href="/history"
            aria-current={location === '/history' ? 'page' : undefined}
          >
            History
          </Link>
        </nav>
      </div>
    </header>
  )
}

const masthead = css({
  bg: 'w2k.surface.brand',
  color: 'w2k.text.inverse',
  px: 'clamp(16px, 4vw, 48px)',
  width: 'full',
})

const inner = css({
  alignItems: 'center',
  display: 'flex',
  justifyContent: 'space-between',
  gap: 'w2k.20',
  marginInline: 'auto',
  maxWidth: '1440px',
  minHeight: '50px',
  '@media (max-width: 360px)': {
    flexWrap: 'wrap',
    columnGap: 'w2k.20',
    rowGap: '0',
  },
})

const brand = css({
  color: 'inherit',
  textStyle: 'w2k.brand',
  whiteSpace: 'nowrap',
  _focusVisible: { focusVisibleRing: 'outside' },
})

const brandAccent = css({ color: 'w2k.brand.accent' })

const navigation = css({
  alignItems: 'stretch',
  alignSelf: 'stretch',
  display: 'flex',
  gap: 'w2k.20',
})

const navLink = css({
  alignItems: 'center',
  borderBottom: '3px solid transparent',
  borderTop: '3px solid transparent',
  color: 'w2k.text.inverse',
  display: 'inline-flex',
  minHeight: '50px',
  textStyle: 'w2k.navigation',
  transitionDuration: 'fast',
  transitionProperty: 'color, border-color',
  _hover: { color: 'w2k.navigation.active' },
  _focusVisible: { focusVisibleRing: 'outside' },
  '&[aria-current="page"]': {
    borderBottomColor: 'w2k.navigation.active',
    color: 'w2k.navigation.active',
  },
})
