// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Breadcrumbs } from '../../sealed/components'
import { rootOf } from '../../sealed/element'
import { createShopClient } from '../api/client'
import { storedShopState } from '../api/tokens'
import { createI18n } from '../i18n/i18n'
import { StorefrontProvider } from '../store/context'
import { completeStore } from '../store/store'
import { Link } from './link'
import { marketPathAt, setMarketPath } from './market'
import { navigate, useLocation } from './router'

// #1953: a market's own path (`/uk`) opens the shop in that market, and every address on it stays under the path.

afterEach(() => {
  cleanup()
  setMarketPath(null)
  vi.restoreAllMocks()
})
beforeEach(() => history.replaceState(null, '', '/'))

const store = completeStore({ name: 'Juniper', mainLanguage: 'en', pricingCurrency: 'USD', pricesIncludeTax: false, timeZone: 'UTC' })
const Where = () => <p data-testid="where">{useLocation().path}</p>
const page = (address = '/') => (
  <StorefrontProvider value={{ client: createShopClient(), store, locale: 'en', mode: 'live', poweredBy: null }} address={address}>
    <Link href="/products/linen/">Linen</Link>
    <Breadcrumbs crumbs={[{ label: 'Home', href: '/' }, { label: 'Cart', href: '/cart/' }]} t={createI18n('en').t} />
    <Where />
  </StorefrontProvider>
)
const crumbHref = () => [...(rootOf(document.querySelector('df-sealed') as Element)?.querySelectorAll('a') ?? [])][0]?.getAttribute('href')

describe('a market’s own path', () => {
  it('is the first segment of an address the built page doesn’t start with, never core’s own or a language’s', () => {
    expect(marketPathAt('/uk/', '/')).toBe('uk')
    expect(marketPathAt('/uk', '/')).toBe('uk')
    expect(marketPathAt('/eu/products/linen/', '/products/linen/')).toBe('eu')
    expect(marketPathAt('/uk/products/brand-new/', '/_fallback/product/')).toBe('uk')
    expect(marketPathAt('/uk/hi/faq/', '/hi/faq/')).toBe('uk')
    for (const [path, built] of [
      ['/', '/'],
      ['/faq/', '/faq/'],
      ['/hi/faq/', '/hi/faq/'],
      ['/products/brand-new/', '/_fallback/product/'],
      ['/hi/products/brand-new/', '/hi/_fallback/product/'],
      ['/UK/', '/'],
      ['/%75k/', '/'],
    ] as const)
      expect(marketPathAt(path, built), path).toBeNull()
  })

  it('keeps links, the breadcrumbs and navigate() under the path, and the page’s own path without it', () => {
    history.replaceState(null, '', '/uk/cart/')
    setMarketPath('uk')
    const assign = vi.spyOn(location, 'assign').mockImplementation(() => undefined)
    render(page())
    expect(screen.getByText('Linen').getAttribute('href')).toBe('/uk/products/linen/')
    expect(crumbHref()).toBe('/uk/')
    expect(screen.getByTestId('where').textContent).toBe('/cart/')
    act(() => navigate('/checkout/'))
    expect(assign).toHaveBeenCalledWith('/uk/checkout/')
  })

  it('hydrates the built page as written, then moves its links under the path', async () => {
    const html = renderToString(page('/cart/'))
    expect(html).toContain('href="/products/linen/"')
    const element = document.body.appendChild(document.createElement('div'))
    element.innerHTML = html
    history.replaceState(null, '', '/uk/cart/')
    setMarketPath('uk')
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    let root: Root | undefined
    await act(async () => {
      root = hydrateRoot(element, page('/cart/'))
    })
    expect(element.querySelector('a')?.getAttribute('href')).toBe('/uk/products/linen/')
    expect(errors).not.toHaveBeenCalled()
    act(() => root?.unmount())
    element.remove()
  })

  it('names the market to the Shop API, and none off the path', () => {
    expect(storedShopState().market).toBeUndefined()
    setMarketPath('uk')
    expect(storedShopState().market).toBe('uk')
  })

  it('leaves every address as it is off a market’s path', () => {
    render(page())
    expect(screen.getByText('Linen').getAttribute('href')).toBe('/products/linen/')
    expect(crumbHref()).toBe('/')
  })
})
