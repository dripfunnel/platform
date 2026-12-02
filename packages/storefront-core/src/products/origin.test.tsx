// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Provided, shopAnswering } from '../../test/shop'
import { useCollection } from '../collections/collections'
import { setRouterBase } from '../platform/browser/router'
import { openedFromListing, rememberListing } from './origin'

// The listing a product page was opened from, for its breadcrumb (#1764).

const referrer = (value: string) => vi.spyOn(document, 'referrer', 'get').mockReturnValue(value)
const navigation = (type: string) => vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type } as PerformanceNavigationTiming])
const here = () => location.origin

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  setRouterBase(null)
  sessionStorage.clear()
})
beforeEach(() => {
  history.replaceState(null, '', '/')
  navigation('navigate')
})

describe('openedFromListing', () => {
  it('names the collection the shopper came from, and All products without a name', () => {
    rememberListing({ href: '/collections/swaddles/', name: 'Swaddles' })
    referrer(`${here()}/collections/swaddles/`)
    expect(openedFromListing()).toEqual({ href: '/collections/swaddles/', name: 'Swaddles' })
    rememberListing({ href: '/collections/all/', name: null })
    referrer(`${here()}/collections/all/?sort=price`)
    expect(openedFromListing()).toEqual({ href: '/collections/all/', name: null })
  })

  it('reads a referrer inside the studio frame without the frame’s prefix', () => {
    setRouterBase('/__studio/abc/')
    rememberListing({ href: '/collections/swaddles/', name: 'Swaddles' })
    referrer(`${here()}/__studio/abc/collections/swaddles/`)
    expect(openedFromListing()).toEqual({ href: '/collections/swaddles/', name: 'Swaddles' })
    referrer(`${here()}/__studio/abc/collections/other/`)
    expect(openedFromListing()).toBeNull()
  })

  it('has none from search, Home, the cart, another site, or a page opened directly', () => {
    rememberListing({ href: '/collections/swaddles/', name: 'Swaddles' })
    for (const from of [`${here()}/search/?q=wrap`, `${here()}/`, `${here()}/cart/`, 'https://elsewhere.example/collections/swaddles/', '']) {
      referrer(from)
      expect(openedFromListing()).toBeNull()
    }
  })

  it('has none on a reload, nor when the last listing seen is not the page the shopper came from', () => {
    rememberListing({ href: '/collections/swaddles/', name: 'Swaddles' })
    referrer(`${here()}/collections/swaddles/`)
    navigation('reload')
    expect(openedFromListing()).toBeNull()
    navigation('navigate')
    rememberListing({ href: '/collections/all/', name: null })
    expect(openedFromListing()).toBeNull()
  })

  it('has none when nothing was remembered, or storage holds something else', () => {
    referrer(`${here()}/collections/swaddles/`)
    expect(openedFromListing()).toBeNull()
    sessionStorage.setItem('df:listing', '{"href":1}')
    expect(openedFromListing()).toBeNull()
  })
})

const Listing = () => <p data-testid="found">{useCollection().found}</p>
const answerListing = (collection: unknown) =>
  shopAnswering((asked) =>
    asked.query.startsWith('query Collection(')
      ? { data: { collection } }
      : { data: { products: { nodes: [], pageInfo: { endCursor: null, hasNextPage: false, hasPreviousPage: false, startCursor: null }, facets: [] } } },
  )

describe('a listing page', () => {
  it('remembers itself by name, and All products without one', async () => {
    history.replaceState(null, '', '/collections/swaddles/')
    answerListing({ id: 'c1', name: 'Swaddles', slug: 'swaddles', description: null, image: null })
    render(<Provided><Listing /></Provided>)
    await waitFor(() => expect(screen.getByTestId('found').textContent).toBe('found'))
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem('df:listing') ?? 'null')).toEqual({ href: '/collections/swaddles/', name: 'Swaddles' }))
    cleanup()
    history.replaceState(null, '', '/collections/all/')
    answerListing(null)
    render(<Provided><Listing /></Provided>)
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem('df:listing') ?? 'null')).toEqual({ href: '/collections/all/', name: null }))
  })
})
