// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Provided, shopAnswering } from '../../test/shop'
import { useMenuGroups } from '../platform/store/menu'
import { useCollectionProducts, type CollectionCard } from './collections'

// A home page's collection rows and "Shop by category" without a theme working out slugs or filtering the menu.

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
beforeEach(() => history.replaceState(null, '', '/'))

const product = (n: number) => ({ id: `p${n}`, name: `Shirt ${n}`, slug: `shirt-${n}`, productType: 'physical', inStock: true, price: { amount: '1000', currency: 'USD' }, compareAt: null, maxPrice: null, photo: null, badges: [] })
const linen: CollectionCard = { id: 'c1', name: 'Linen', description: null, href: '/collections/linen/', image: null }

const Row = ({ collection, first }: { collection: CollectionCard | undefined; first?: number }) => {
  const row = useCollectionProducts(collection, first)
  return <p data-testid="row">{`${row.status}:${row.products.map((p) => p.name).join(',')}`}</p>
}

const Groups = () => (
  <p data-testid="groups">
    {useMenuGroups()
      .map((g) => `${g.label}>${g.children.map((c) => c.label).join('+')}`)
      .join(' ')}
  </p>
)

describe('useCollectionProducts', () => {
  it('lists a collection card’s products by its slug, up to `first`', async () => {
    const asked = shopAnswering(() => ({ data: { products: { nodes: [1, 2, 3].map(product), pageInfo: { endCursor: 'e', hasNextPage: false, hasPreviousPage: false, startCursor: 's' }, facets: [] } } }))
    render(<Provided><Row collection={linen} first={2} /></Provided>)
    await waitFor(() => expect(screen.getByTestId('row').textContent).toBe('ready:Shirt 1,Shirt 2'))
    expect(asked.find((a) => a.query.startsWith('query Listing'))?.variables).toMatchObject({ collection: 'linen' })
  })

  it('asks nothing without a collection', async () => {
    const asked = shopAnswering(() => ({ data: null }))
    render(<Provided><Row collection={undefined} /></Provided>)
    await new Promise((r) => setTimeout(r, 50))
    expect(asked).toHaveLength(0)
    expect(screen.getByTestId('row').textContent).toMatch(/:$/)
  })
})

describe('useMenuGroups', () => {
  it('gives only the menu items that have children', async () => {
    const item = (id: string, label: string, slug: string, children: unknown[] = []) => ({ id, label, kind: 'collection', collectionSlug: slug, url: null, children })
    shopAnswering(() => ({ data: { menu: [item('m1', 'Women', 'women', [item('m2', 'Dresses', 'dresses')]), item('m3', 'Sale', 'sale')] } }))
    render(<Provided><Groups /></Provided>)
    await waitFor(() => expect(screen.getByTestId('groups').textContent).toBe('Women>Dresses'))
  })
})
