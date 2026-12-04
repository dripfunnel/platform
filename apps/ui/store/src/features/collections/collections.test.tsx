// @vitest-environment happy-dom
import { ApiError } from '@dripfunnel/shared/graphql'
import { idParam, searchParam } from '@dripfunnel/shared/search'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import type { Collection, CollectionRule, CollectionSummary } from '../../api/collections'
import type { Facet } from '../../api/productEditor'
import type { Acting } from '../../api/shell'
import { fill, messages } from '../../messages'

// CatCollections driven as the merchant would: the list, a new collection from filter blocks, an edit, a delete.

const words = messages.collections
const e = words.editor

const api = vi.hoisted(() => ({
  loadCollections: vi.fn(),
  loadCollection: vi.fn(),
  searchPickable: vi.fn(),
  previewCollection: vi.fn(),
  saveCollection: vi.fn(),
  deleteCollection: vi.fn(),
  loadMarketCountries: vi.fn(),
}))
vi.mock('../../api/collections', () => api)
const editorApi = vi.hoisted(() => ({ loadProductBasics: vi.fn(), uploadPhoto: vi.fn() }))
const filtersApi = vi.hoisted(() => ({ loadFilters: vi.fn(), saveFilter: vi.fn(), mergeValues: vi.fn(), deleteFilter: vi.fn() }))
vi.mock('../../api/filters', () => filtersApi)
vi.mock('../../api/productEditor', () => editorApi)
const menuApi = vi.hoisted(() => ({ loadMenu: vi.fn(), saveMenu: vi.fn() }))
vi.mock('../../api/menu', () => menuApi)

const { CollectionsPage } = await import('./CollectionsPage')

const owner: Acting = { store: { id: 's1', name: 'Kesari' }, role: 'owner', tier: null, seller: null, plan: null, permissions: ['catalog.read', 'catalog.write'] }
const staff: Acting = { ...owner, role: 'staff', permissions: ['catalog.read'] }

const facets: Facet[] = [
  { id: 'fabric', name: 'Fabric', shopperVisible: true, values: [{ id: 'linen', name: 'Linen' }, { id: 'cotton', name: 'Cotton' }] },
  { id: 'occasion', name: 'Occasion', shopperVisible: true, values: [{ id: 'wedding', name: 'Wedding' }] },
]
const block = (kind: string, rest: Partial<CollectionRule>): CollectionRule => ({ kind, joiner: 'and', valueIds: [], valueMatch: null, nameMatch: null, productIds: [], text: null, productId: null, versionId: null, currency: null, min: null, max: null, ...rest })
const filterRule = (valueIds: string[], joiner = 'and') => block('filter_value', { valueIds, valueMatch: 'any', joiner })
const picksRule = (productIds: string[]) => block('picks', { productIds })
const summary = (c: Partial<CollectionSummary> & Pick<CollectionSummary, 'id' | 'name'>): CollectionSummary => ({ visible: true, parentId: null, inheritParent: false, imageAssetId: null, rules: [], products: 0, computedAt: '2026-10-05T09:00:00Z', ...c })
const summer = summary({ id: 'c1', name: 'Summer edit', rules: [filterRule(['linen', 'cotton'])], products: 18 })
const men = summary({ id: 'c2', name: 'Men', rules: [picksRule(['p1'])], products: 42 })
const shirts = summary({ id: 'c3', name: 'Shirts', parentId: 'c2', inheritParent: true, rules: [filterRule(['linen'])], products: 7, computedAt: null })
const offer = summary({ id: 'c4', name: 'Staff picks', visible: false, rules: [picksRule(['p3'])], products: 5 })

const full = (c: Partial<Collection> & Pick<Collection, 'id' | 'name'>): Collection => ({ slug: 'x', description: '', parentId: null, inheritParent: false, visible: true, imageAssetId: null, sort: 'manual', seoTitle: null, seoDescription: null, revision: 3, rules: [], ...c })

const settle = (ms = 0) => act(async () => new Promise((resolve) => setTimeout(resolve, ms)))

const show = async (acting: Acting = owner, path = '/collections', readOnly = false) => {
  const root = createRootRoute({ component: Outlet })
  const app = createRoute({ getParentRoute: () => root, id: '_app', loader: () => ({ acting, state: { readOnly } }), component: Outlet })
  const page = createRoute({ getParentRoute: () => app, path: '/collections', validateSearch: z.looseObject({ edit: idParam, name: searchParam }), component: CollectionsPage })
  const router = createRouter({ routeTree: root.addChildren([app.addChildren([page])]), history: createMemoryHistory({ initialEntries: [path] }) })
  await act(async () => {
    render(<RouterProvider router={router} />)
  })
  await settle()
  return router
}

beforeEach(() => {
  api.loadCollections.mockResolvedValue([summer, men, shirts, offer])
  api.loadMarketCountries.mockResolvedValue(['IN'])
  api.previewCollection.mockResolvedValue({ count: 0, products: [] })
  api.searchPickable.mockResolvedValue([])
  filtersApi.loadFilters.mockResolvedValue(facets.map((f, position) => ({ ...f, position, revision: 1, values: f.values.map((v) => ({ ...v, products: 0 })) })))
  editorApi.loadProductBasics.mockResolvedValue({ pricingCurrency: 'INR' })
  menuApi.loadMenu.mockResolvedValue(null)
})

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})

// AssetImage reads a store file with the acting headers; here every file is a tiny PNG.
const serveAssets = () => {
  const fetch = vi.fn(async () => new Response(new Blob(['png'], { type: 'image/png' })))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

const row = (name: string) => screen.getByRole('link', { name: `Open ${name}` })

describe('the collections list', () => {
  it('nests children under their parents and says what each holds, how many, and whether shoppers see it', async () => {
    await show()
    const rows = within(screen.getByRole('list', { name: words.list.label })).getAllByRole('link')
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual(['Open Summer edit', 'Open Men', 'Open Shirts', 'Open Staff picks'])
    expect(within(row('Summer edit')).getByText('Fabric is Linen or Cotton')).toBeTruthy()
    expect(within(row('Summer edit')).getByText('Filters · 1 block')).toBeTruthy()
    expect(within(row('Men')).getByText('42 picked')).toBeTruthy()
    expect(within(row('Shirts')).getByText('Inside Men · only products also there')).toBeTruthy()
    expect(within(row('Shirts')).getByText('Updating… 7 so far')).toBeTruthy()
    expect(within(row('Staff picks')).getByText(words.list.hidden)).toBeTruthy()
  })

  it('shows a collection’s image as its thumbnail, and the placeholder where it has none', async () => {
    const fetch = serveAssets()
    api.loadCollections.mockResolvedValue([{ ...men, imageAssetId: 'a9' }, summer])
    await show()
    await settle()
    expect(fetch).toHaveBeenCalledWith('/api/assets/a9', expect.anything())
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(row('Men').querySelector('img.df-colls-thumb')).toBeTruthy()
    expect(row('Summer edit').querySelector('img')).toBeNull()
  })

  it('suggests what is coming up in the store’s markets, and starts a hand-picked one from it', async () => {
    vi.useFakeTimers({ now: new Date('2026-10-06T00:00:00Z'), shouldAdvanceTime: true })
    const router = await show()
    vi.useRealTimers()
    expect(screen.getByText(words.seasonal.label)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '+ Diwali' }))
    await settle()
    expect(router.state.location.search).toEqual({ edit: 'new', name: 'Diwali' })
    expect((screen.getByLabelText(e.name) as HTMLInputElement).value).toBe('Diwali')
    expect(screen.getByRole('searchbox', { name: e.search })).toBeTruthy()
  })

  it('explains collections when there are none, with an example in the store’s currency', async () => {
    api.loadCollections.mockResolvedValue([])
    await show()
    expect(screen.getByRole('heading', { name: words.empty.title })).toBeTruthy()
    expect(screen.getByText(/Gifts under ₹999/)).toBeTruthy()
    expect(screen.getByRole('button', { name: words.empty.action })).toBeTruthy()
    // A store with no currency yet gets the example without a price, not one with a hole in it.
    cleanup()
    editorApi.loadProductBasics.mockResolvedValue({ pricingCurrency: null })
    await show()
    expect(screen.getByText(words.empty.bodyNoPrice)).toBeTruthy()
  })

  it('shows the error with a retry that loads again', async () => {
    api.loadCollections.mockRejectedValueOnce(new Error('offline'))
    await show()
    expect(screen.getByText(words.error.title)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: words.error.retry }))
    await settle()
    expect(api.loadCollections).toHaveBeenCalledTimes(2)
    expect(row('Men')).toBeTruthy()
  })

  it('lets staff and a read-only store look without changing, and tells a seat without the catalogue it can’t see them', async () => {
    for (const [acting, readOnly] of [[staff, false], [owner, true]] as const) {
      await show(acting, '/collections', readOnly)
      expect(screen.getByText(words.viewOnly)).toBeTruthy()
      expect(screen.queryByRole('button', { name: words.create })).toBeNull()
      expect(screen.queryByText(words.seasonal.label)).toBeNull()
      cleanup()
    }
    api.loadCollection.mockResolvedValue(full({ id: 'c2', name: 'Men' }))
    await show(staff, '/collections?edit=c2')
    await settle()
    expect((screen.getByLabelText(e.name) as HTMLInputElement).readOnly).toBe(true)
    expect(screen.queryByRole('button', { name: e.save })).toBeNull()
    cleanup()
    api.loadCollections.mockClear()
    await show({ ...owner, permissions: [] })
    expect(screen.getByRole('heading', { name: words.denied.title })).toBeTruthy()
    expect(api.loadCollections).not.toHaveBeenCalled()
  })
})

describe('a collection being made or changed', () => {
  it('fills from filter blocks: previews what they hold as they change, needs a name, then saves and goes back to the list', async () => {
    api.previewCollection.mockResolvedValue({ count: 2, products: [{ id: 'p1', name: 'Mara Linen Shirt' }, { id: 'p2', name: 'Linen Kurta' }] })
    api.saveCollection.mockResolvedValue({ id: 'c9', revision: 1 })
    const router = await show(owner, '/collections?edit=new')
    expect(document.activeElement).toBe(screen.getByLabelText(e.name))
    fireEvent.click(screen.getByRole('button', { name: 'Linen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cotton' }))
    fireEvent.change(screen.getByRole('combobox', { name: e.addBlock }), { target: { value: 'occasion' } })
    fireEvent.click(screen.getByRole('button', { name: 'Wedding' }))
    await settle(350)
    const blocks = [{ kind: 'filter_value', valueIds: ['linen', 'cotton'], valueMatch: 'any', joiner: 'or' }, { kind: 'filter_value', valueIds: ['wedding'], valueMatch: 'any', joiner: 'or' }]
    expect(api.previewCollection).toHaveBeenLastCalledWith({ rules: blocks, parentId: null, inheritParent: false })
    expect(screen.getByRole('heading', { name: '2 products match' })).toBeTruthy()
    expect(screen.getByText('Mara Linen Shirt')).toBeTruthy()
    // No name: said beside the field, which takes focus; nothing saved.
    screen.getByRole('button', { name: e.save }).focus()
    fireEvent.click(screen.getByRole('button', { name: e.save }))
    const name = screen.getByLabelText(e.name)
    expect(api.saveCollection).not.toHaveBeenCalled()
    expect(document.getElementById(name.getAttribute('aria-describedby') ?? '')?.textContent).toBe(e.nameMissing)
    expect(document.activeElement).toBe(name)
    fireEvent.change(name, { target: { value: 'Wedding linen' } })
    fireEvent.click(screen.getByRole('button', { name: e.save }))
    await settle()
    expect(api.saveCollection).toHaveBeenCalledWith(null, null, expect.objectContaining({ name: 'Wedding linen', rules: blocks }))
    expect(router.state.location.search).toEqual({})
    expect(screen.getByText('“Wedding linen” saved — filling in the background')).toBeTruthy()
    expect(api.loadCollections).toHaveBeenCalledTimes(2)
  })

  it('shows each previewed product’s image in its tile, and the striped box where it has none', async () => {
    const fetch = serveAssets()
    api.previewCollection.mockResolvedValue({ count: 2, products: [{ id: 'p1', name: 'Mara Linen Shirt', imageAssetId: 'a1' }, { id: 'p2', name: 'Linen Kurta', imageAssetId: null }] })
    await show(owner, '/collections?edit=new')
    fireEvent.click(screen.getByRole('button', { name: 'Linen' }))
    await settle(350)
    const tile = (name: string) => screen.getByText(name).closest('li') as HTMLElement
    expect(tile('Mara Linen Shirt').querySelector('img')).toBeTruthy()
    expect(fetch).toHaveBeenCalledWith('/api/assets/a1', expect.anything())
    expect(tile('Linen Kurta').querySelector('img')).toBeNull()
    expect(tile('Linen Kurta').querySelector('span[aria-hidden="true"]')).toBeTruthy()
  })

  it('shows the picked products’ images too, whether read from the collection or found by search', async () => {
    const fetch = serveAssets()
    api.loadCollection.mockResolvedValue(full({ id: 'c2', name: 'Men', rules: [picksRule(['p1', 'p3'])] }))
    const known: Record<string, { name: string; imageAssetId: string | null }> = { p1: { name: 'Mara Linen Shirt', imageAssetId: 'a1' }, p3: { name: 'Plain Tee', imageAssetId: null }, p2: { name: 'Indigo Kurta', imageAssetId: 'a2' } }
    api.previewCollection.mockImplementation(async ({ rules }: { rules: { productIds?: string[] }[] }) => {
      const ids = rules.flatMap((r) => r.productIds ?? [])
      return { count: ids.length, products: ids.map((id) => ({ id, ...known[id] })) }
    })
    api.searchPickable.mockResolvedValue([{ id: 'p2', name: 'Indigo Kurta', visible: true, approval: null, photoUrl: '/api/assets/a2' }])
    await show(owner, '/collections?edit=c2')
    await settle(350)
    const tile = (name: string) => screen.getByText(name, { selector: 'strong' }).closest('li') as HTMLElement
    expect(tile('Mara Linen Shirt').querySelector('img')).toBeTruthy()
    expect(tile('Plain Tee').querySelector('img')).toBeNull()
    fireEvent.click(screen.getByRole('checkbox', { name: /Indigo Kurta/ }))
    await settle(350)
    expect(tile('Indigo Kurta').querySelector('img')).toBeTruthy()
    expect(fetch).toHaveBeenCalledWith('/api/assets/a1', expect.anything())
    expect(fetch).toHaveBeenCalledWith('/api/assets/a2', expect.anything())
  })

  it('joins blocks by AND or OR, each switch between two blocks, and says AND is read before OR', async () => {
    api.saveCollection.mockResolvedValue({ id: 'c9', revision: 1 })
    await show(owner, '/collections?edit=new')
    fireEvent.change(screen.getByLabelText(e.name), { target: { value: 'Mixed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Linen' }))
    expect(screen.queryByRole('group', { name: 'How filter 1 and filter 2 combine' })).toBeNull()
    fireEvent.change(screen.getByRole('combobox', { name: e.addBlock }), { target: { value: 'picks' } })
    const join = within(screen.getByRole('group', { name: 'How filter 1 and filter 2 combine' }))
    expect(join.getByRole('button', { name: e.joinOr }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(join.getByRole('button', { name: e.joinAnd }))
    expect(join.getByRole('button', { name: e.joinAnd }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText(e.joinNote)).toBeTruthy()
    // One Pick products block at most: the option goes once it is there.
    expect(within(screen.getByRole('combobox', { name: e.addBlock })).queryByRole('option', { name: e.blockPicks })).toBeNull()
    api.searchPickable.mockResolvedValue([{ id: 'p2', name: 'Indigo Kurta', visible: true, approval: null }])
    fireEvent.change(screen.getByLabelText(e.search), { target: { value: 'kurta' } })
    await settle(350)
    fireEvent.click(screen.getByRole('checkbox', { name: /Indigo Kurta/ }))
    fireEvent.click(screen.getByRole('button', { name: e.save }))
    await settle()
    expect(api.saveCollection.mock.calls[0]?.[2]).toMatchObject({
      rules: [{ kind: 'filter_value', valueIds: ['linen'], valueMatch: 'any', joiner: 'or' }, { kind: 'picks', productIds: ['p2'], joiner: 'and' }],
    })
    expect(screen.getByText('“Mixed” saved — filling in the background')).toBeTruthy()
  })

  it('offers "Name has exact word" in both dropdowns and previews the word match (#1905)', async () => {
    await show(owner, '/collections?edit=new')
    expect(within(screen.getByRole('combobox', { name: e.addBlock })).getByRole('option', { name: e.nameHasWord })).toBeTruthy()
    const field = screen.getByRole('combobox', { name: 'Filter 1: what to match' })
    expect(within(field).getByRole('option', { name: e.nameHasWord })).toBeTruthy()
    fireEvent.change(field, { target: { value: 'name-word' } })
    fireEvent.change(screen.getByLabelText('Filter 1: name contains'), { target: { value: 'shirt' } })
    await settle(350)
    expect(api.previewCollection).toHaveBeenLastCalledWith(expect.objectContaining({ rules: [{ kind: 'name_contains', text: 'shirt', nameMatch: 'word', joiner: 'or' }] }))
  })

  it('removes a block with its ×, and sends the values as any or all of them', async () => {
    await show(owner, '/collections?edit=new')
    fireEvent.click(screen.getByRole('button', { name: 'Linen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cotton' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter 1: how many values' }), { target: { value: 'all' } })
    fireEvent.change(screen.getByRole('combobox', { name: e.addBlock }), { target: { value: 'name' } })
    await settle(350)
    expect(api.previewCollection).toHaveBeenLastCalledWith(expect.objectContaining({ rules: [{ kind: 'filter_value', valueIds: ['linen', 'cotton'], valueMatch: 'all', joiner: 'or' }] }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter 1' }))
    expect(screen.queryByRole('button', { name: 'Linen' })).toBeNull()
    expect(screen.getByLabelText('Filter 1: name contains')).toBeTruthy()
  })

  it('names the pricing currency in the price note, and leaves it out rather than showing an empty one', async () => {
    await show(owner, '/collections?edit=new')
    expect(screen.getByText(fill(e.priceNote, { currency: 'INR' }))).toBeTruthy()
    cleanup()
    editorApi.loadProductBasics.mockResolvedValue({ pricingCurrency: null })
    await show(owner, '/collections?edit=new')
    expect(screen.getByText(e.priceNoteNoCurrency)).toBeTruthy()
  })

  it('says when the preview didn’t load, keeping the rules', async () => {
    api.previewCollection.mockRejectedValue(new Error('offline'))
    await show(owner, '/collections?edit=new')
    fireEvent.click(screen.getByRole('button', { name: 'Linen' }))
    await settle(350)
    expect(screen.getByText(e.previewFailed)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Linen' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('edits a hand-picked collection at the revision read, adding a product found by search', async () => {
    serveAssets()
    api.loadCollection.mockResolvedValue(full({ id: 'c2', name: 'Men', revision: 3, imageAssetId: 'a7', sort: 'price_asc', seoTitle: 'Men’s edit', seoDescription: 'Shirts and kurtas', rules: [picksRule(['p1'])] }))
    api.previewCollection.mockImplementation(async ({ rules }: { rules: { productIds?: string[] }[] }) => {
      const ids = rules.flatMap((r) => r.productIds ?? [])
      return { count: ids.length, products: ids.map((id) => ({ id, name: id, imageAssetId: null })) }
    })
    api.searchPickable.mockResolvedValue([{ id: 'p1', name: 'Mara Linen Shirt', visible: true, approval: null }, { id: 'p2', name: 'Indigo Kurta', visible: false, approval: null }])
    api.saveCollection.mockResolvedValue({ id: 'c2', revision: 4 })
    await show(owner, '/collections?edit=c2')
    await settle(350)
    expect(screen.getByRole('heading', { name: '1 product picked' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText(e.search), { target: { value: 'kurta' } })
    await settle(350)
    expect(api.searchPickable).toHaveBeenLastCalledWith('kurta')
    fireEvent.click(screen.getByRole('checkbox', { name: /Indigo Kurta/ }))
    await settle(350)
    expect(screen.getByRole('heading', { name: '2 products picked' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: e.save }))
    await settle()
    expect(api.saveCollection).toHaveBeenCalledWith('c2', 3, expect.objectContaining({ rules: [{ kind: 'picks', productIds: ['p1', 'p2'], joiner: 'and' }] }))
    // An untouched image and what this screen doesn't draw go back as read, so a save never clears them.
    expect(api.saveCollection.mock.calls[0]?.[2]).toMatchObject({ imageAssetId: 'a7', sort: 'price_asc', seoTitle: 'Men’s edit', seoDescription: 'Shirts and kurtas' })
  })

  it('uploads an image for a new collection and saves it with it', async () => {
    serveAssets()
    editorApi.uploadPhoto.mockResolvedValue({ ok: true, assetId: 'a1' })
    api.saveCollection.mockResolvedValue({ id: 'c9', revision: 1 })
    await show(owner, '/collections?edit=new')
    expect(screen.getByText(e.noImage)).toBeTruthy()
    fireEvent.change(screen.getByLabelText(e.name), { target: { value: 'Festive' } })
    const file = new File(['png'], 'festive.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText(e.image, { selector: 'input' }), { target: { files: [file] } })
    await settle()
    expect(editorApi.uploadPhoto).toHaveBeenCalledWith(file)
    expect(screen.getByRole('img', { name: e.imageAlt })).toBeTruthy()
    expect(screen.getByText(e.replaceImage)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: e.save }))
    await settle()
    expect(api.saveCollection).toHaveBeenCalledWith(null, null, expect.objectContaining({ name: 'Festive', imageAssetId: 'a1' }))
  })

  it('removes a collection’s image, saving none', async () => {
    serveAssets()
    api.loadCollection.mockResolvedValue(full({ id: 'c2', name: 'Men', imageAssetId: 'a7' }))
    api.saveCollection.mockResolvedValue({ id: 'c2', revision: 4 })
    await show(owner, '/collections?edit=c2')
    await settle()
    expect(screen.getByRole('img', { name: e.imageAlt })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: e.removeImage }))
    expect(document.activeElement).toBe(screen.getByLabelText(e.image, { selector: 'input' }))
    expect(screen.getByText(e.noImage)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: e.save }))
    await settle()
    expect(api.saveCollection.mock.calls[0]?.[2]).toMatchObject({ imageAssetId: null })
  })

  it('says why an image was refused, keeping the one there, and won’t save mid-upload', async () => {
    serveAssets()
    let finish: (r: { ok: false; code: 'TOO_LARGE' }) => void = () => undefined
    editorApi.uploadPhoto.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    api.loadCollection.mockResolvedValue(full({ id: 'c2', name: 'Men', imageAssetId: 'a7' }))
    await show(owner, '/collections?edit=c2')
    fireEvent.change(screen.getByLabelText(e.image, { selector: 'input' }), { target: { files: [new File(['x'], 'big.png', { type: 'image/png' })] } })
    expect(screen.getByText(e.uploadingImage)).toBeTruthy()
    expect((screen.getByRole('button', { name: e.save }) as HTMLButtonElement).disabled).toBe(true)
    await act(async () => finish({ ok: false, code: 'TOO_LARGE' }))
    expect(screen.getByRole('alert').textContent).toBe(e.imageRefused.TOO_LARGE)
    expect(screen.getByRole('img', { name: e.imageAlt })).toBeTruthy()
    expect((screen.getByRole('button', { name: e.save }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('keeps the form and says why when the save is refused', async () => {
    api.loadCollection.mockResolvedValue(full({ id: 'c2', name: 'Men' }))
    api.saveCollection.mockRejectedValue(new ApiError('STALE_REVISION', 'stale'))
    await show(owner, '/collections?edit=c2')
    fireEvent.change(screen.getByLabelText(e.name), { target: { value: 'Menswear' } })
    fireEvent.click(screen.getByRole('button', { name: e.save }))
    await settle()
    expect(screen.getByRole('alert').textContent).toBe(words.refused.STALE_REVISION)
    expect((screen.getByLabelText(e.name) as HTMLInputElement).value).toBe('Menswear')
  })

  it('narrows a child to its parent, saying how the counts flow', async () => {
    api.previewCollection.mockResolvedValue({ count: 3, products: [] })
    await show(owner, '/collections?edit=new')
    fireEvent.change(screen.getByLabelText(e.name), { target: { value: 'Linen shirts' } })
    fireEvent.change(screen.getByRole('combobox', { name: e.parentTitle }), { target: { value: 'c2' } })
    await settle(350)
    expect((screen.getByRole('checkbox', { name: 'Only show products that are also in Men' }) as HTMLInputElement).checked).toBe(true)
    expect(screen.getByText('Men · 42 → narrowed by your rules → Linen shirts · 3')).toBeTruthy()
    expect(api.previewCollection).toHaveBeenLastCalledWith(expect.objectContaining({ parentId: 'c2', inheritParent: true }))
    // Only top-level collections, and never itself, can be its parent.
    expect(within(screen.getByRole('combobox', { name: e.parentTitle })).getAllByRole('option').map((o) => o.textContent)).toEqual([e.topLevel, 'Inside Summer edit', 'Inside Men', 'Inside Staff picks'])
  })

  it('deletes after saying the products stay and the menu loses it', async () => {
    api.loadCollection.mockResolvedValue(full({ id: 'c2', name: 'Men' }))
    menuApi.loadMenu.mockResolvedValue({ name: 'Main', revision: 1, items: [{ id: 'm1', parentId: null, kind: 'collection', label: 'Men', collectionId: 'c2', url: null }] })
    api.deleteCollection.mockResolvedValue(undefined)
    await show(owner, '/collections?edit=c2')
    fireEvent.click(screen.getByRole('button', { name: e.delete }))
    const dialog = within(document.querySelector('dialog') as HTMLElement)
    expect(dialog.getByText(`The 42 products stay in your catalogue — only the group goes. ${e.deleteMenu}`)).toBeTruthy()
    fireEvent.click(dialog.getByRole('button', { name: e.deleteConfirm }))
    await settle()
    expect(api.deleteCollection).toHaveBeenCalledWith('c2')
    expect(screen.getByText('“Men” deleted. Its products are untouched.')).toBeTruthy()
  })

  it('says a collection that isn’t there isn’t there, and one that didn’t load can be tried again', async () => {
    api.loadCollection.mockResolvedValueOnce(null)
    await show(owner, '/collections?edit=gone')
    expect(screen.getByRole('heading', { name: e.notFound.title })).toBeTruthy()
    cleanup()
    api.loadCollection.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(full({ id: 'c2', name: 'Men' }))
    await show(owner, '/collections?edit=c2')
    expect(screen.getByText(e.loadFailed.title)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: words.error.retry }))
    await settle()
    expect((screen.getByLabelText(e.name) as HTMLInputElement).value).toBe('Men')
  })
})

describe('filters', () => {
  const f = filtersApi
  const colour = { id: 'colour', name: 'Colour', position: 1, revision: 7, shopperVisible: true, values: [{ id: 'ow', name: 'Off-white', products: 6 }, { id: 'ow2', name: 'Off white', products: 2 }, { id: 'indigo', name: 'Indigo', products: 5 }] }
  const fabric = { id: 'fabric', name: 'Fabric', position: 0, revision: 7, shopperVisible: true, values: [{ id: 'linen', name: 'Linen', products: 9 }, { id: 'cotton', name: 'Cotton', products: 0 }] }
  const tag = { id: 'tag', name: 'Reorder soon', position: 4, revision: 7, shopperVisible: false, values: [] }
  const dialog = () => within(document.querySelector('dialog') as HTMLElement)

  beforeEach(() => {
    f.loadFilters.mockResolvedValue([fabric, colour, tag])
    f.saveFilter.mockResolvedValue('x')
    f.deleteFilter.mockResolvedValue(true)
  })

  it('shows each filter’s values with their counts, who sees it, the collections using it, and look-alikes', async () => {
    await show(owner, '/collections?tab=filters')
    const fab = within(screen.getByRole('region', { name: 'Fabric' }))
    expect(fab.getByRole('button', { name: 'Linen (9)' })).toBeTruthy()
    expect(fab.getByText('Used by 2 collections')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Reorder soon' })).getByRole('button', { name: 'Reorder soon: only you see these. Show it to shoppers' })).toBeTruthy()
    expect(screen.getByText('“Off-white” and “Off white” look like the same thing.')).toBeTruthy()
    expect(screen.getByRole('heading', { name: words.filters.explainTitle })).toBeTruthy()
  })

  it('creates a filter after it, with a name, then reloads', async () => {
    await show(owner, '/collections?tab=filters')
    fireEvent.click(screen.getByRole('button', { name: words.filters.create }))
    fireEvent.change(dialog().getByLabelText(words.filters.newName), { target: { value: 'Fit' } })
    fireEvent.click(dialog().getByRole('button', { name: words.filters.newConfirm }))
    await settle()
    expect(f.saveFilter).toHaveBeenCalledWith({ id: null, revision: null, name: 'Fit', position: 5, shopperVisible: true, values: [] })
    expect(screen.getByText('“Fit” created — add its values')).toBeTruthy()
    expect(f.loadFilters).toHaveBeenCalledTimes(2)
  })

  it('starts the Add value window in its box, adds on Enter, and keeps it open on an empty value (#1470)', async () => {
    await show(owner, '/collections?tab=filters')
    const fab = () => within(screen.getByRole('region', { name: 'Fabric' }))
    fireEvent.click(fab().getByRole('button', { name: 'Add a value to Fabric' }))
    const box = dialog().getByLabelText(words.filters.addValue)
    expect(document.activeElement).toBe(box)
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(f.saveFilter).not.toHaveBeenCalled()
    expect(dialog().getByText(words.filters.addMissing)).toBeTruthy()
    fireEvent.change(box, { target: { value: 'Bamboo' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    await settle()
    expect(f.saveFilter).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'fabric', values: [{ id: 'linen', name: 'Linen' }, { id: 'cotton', name: 'Cotton' }, { id: null, name: 'Bamboo' }] }))
  })

  it('adds, renames and deletes values, keeping every other value by its id', async () => {
    await show(owner, '/collections?tab=filters')
    const fab = () => within(screen.getByRole('region', { name: 'Fabric' }))
    fireEvent.click(fab().getByRole('button', { name: 'Add a value to Fabric' }))
    fireEvent.change(dialog().getByLabelText(words.filters.addValue), { target: { value: 'Bamboo' } })
    fireEvent.click(dialog().getByRole('button', { name: words.filters.addConfirm }))
    await settle()
    expect(f.saveFilter).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'fabric', revision: 7, values: [{ id: 'linen', name: 'Linen' }, { id: 'cotton', name: 'Cotton' }, { id: null, name: 'Bamboo' }] }))
    fireEvent.click(fab().getByRole('button', { name: 'Linen (9)' }))
    expect(dialog().getByText('9 products use it. Renaming keeps them all; deleting takes it off them.')).toBeTruthy()
    fireEvent.click(dialog().getByRole('button', { name: words.filters.next }))
    fireEvent.change(dialog().getByLabelText(words.filters.renameTo), { target: { value: 'Pure linen' } })
    fireEvent.click(dialog().getByRole('button', { name: words.filters.renameConfirm }))
    await settle()
    expect(f.saveFilter).toHaveBeenLastCalledWith(expect.objectContaining({ values: [{ id: 'linen', name: 'Pure linen' }, { id: 'cotton', name: 'Cotton' }] }))
    expect(screen.getByText('Renamed to “Pure linen” — 9 products updated')).toBeTruthy()
    fireEvent.click(fab().getByRole('button', { name: 'Cotton (0)' }))
    fireEvent.change(dialog().getByRole('combobox'), { target: { value: 'delete' } })
    fireEvent.click(dialog().getByRole('button', { name: words.filters.next }))
    expect(dialog().getByText(words.filters.deleteNone)).toBeTruthy()
    fireEvent.click(dialog().getByRole('button', { name: words.filters.deleteConfirm }))
    await settle()
    expect(f.saveFilter).toHaveBeenLastCalledWith(expect.objectContaining({ values: [{ id: 'linen', name: 'Linen' }] }))
  })

  it('makes a filter internal, merges look-alikes, and says why a change is refused', async () => {
    f.mergeValues.mockResolvedValue(1)
    await show(owner, '/collections?tab=filters')
    fireEvent.click(screen.getByRole('button', { name: 'Colour: shoppers see this. Make it internal' }))
    await settle()
    expect(f.saveFilter).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'colour', shopperVisible: false }))
    expect(screen.getByText('Colour is now internal — only you see it')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: words.filters.merge }))
    expect(dialog().getByText('2 products using “Off white” will use “Off-white”.')).toBeTruthy()
    fireEvent.click(dialog().getByRole('button', { name: words.filters.mergeConfirm }))
    await settle()
    expect(f.mergeValues).toHaveBeenCalledWith('ow', ['ow2'])
    f.saveFilter.mockRejectedValueOnce(new ApiError('DUPLICATE_VALUE', 'dup'))
    fireEvent.click(screen.getByRole('button', { name: 'Add a value to Colour' }))
    fireEvent.change(dialog().getByLabelText(words.filters.addValue), { target: { value: 'indigo' } })
    fireEvent.click(dialog().getByRole('button', { name: words.filters.addConfirm }))
    await settle()
    expect(screen.getByText(words.filters.refused.DUPLICATE_VALUE)).toBeTruthy()
    // A save from an older read is refused, and the filters load again to show the other change.
    f.saveFilter.mockRejectedValueOnce(new ApiError('STALE_REVISION', 'stale'))
    const loads = f.loadFilters.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Fabric: shoppers see this. Make it internal' }))
    await settle()
    expect(screen.getByText(words.filters.refused.STALE_REVISION)).toBeTruthy()
    expect(f.loadFilters.mock.calls.length).toBe(loads + 1)
  })

  it('puts a Delete button on each filter’s card, and asks first what the filter takes with it (#1567)', async () => {
    await show(owner, '/collections?tab=filters')
    for (const name of ['Fabric', 'Colour', 'Reorder soon']) expect(within(screen.getByRole('region', { name })).getByRole('button', { name: fill(words.filters.deleteFilterLabel, { name }) })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Delete the Fabric filter' }))
    expect(dialog().getByRole('heading', { name: 'Delete the Fabric filter?' })).toBeTruthy()
    expect(dialog().getByText('9 product tags go. 2 automatic collections use it and will change.')).toBeTruthy()
    cleanup()
    await show(owner, '/collections?tab=filters')
    fireEvent.click(screen.getByRole('button', { name: 'Delete the Reorder soon filter' }))
    expect(dialog().getByText(words.filters.deleteFilterNone)).toBeTruthy()
  })

  it('words one product tag and one collection in the singular', async () => {
    f.loadFilters.mockResolvedValue([{ ...fabric, values: [{ id: 'linen', name: 'Linen', products: 1 }] }])
    api.loadCollections.mockResolvedValue([summer])
    await show(owner, '/collections?tab=filters')
    fireEvent.click(screen.getByRole('button', { name: 'Delete the Fabric filter' }))
    expect(dialog().getByText(/^1 product tag goes./)).toBeTruthy()
  })

  it('changes nothing on Cancel, and deletes the filter on Delete with a message, then loads the list again', async () => {
    await show(owner, '/collections?tab=filters')
    fireEvent.click(screen.getByRole('button', { name: 'Delete the Fabric filter' }))
    fireEvent.click(dialog().getByRole('button', { name: words.filters.cancel }))
    await settle()
    expect(f.deleteFilter).not.toHaveBeenCalled()
    expect(f.loadFilters).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Delete the Fabric filter' }))
    fireEvent.click(dialog().getByRole('button', { name: words.filters.deleteFilterConfirm }))
    await settle()
    expect(f.deleteFilter).toHaveBeenCalledWith('fabric')
    expect(screen.getByText('Fabric deleted')).toBeTruthy()
    expect(f.loadFilters).toHaveBeenCalledTimes(2)
  })

  it('says so when the filter is already gone', async () => {
    f.deleteFilter.mockRejectedValueOnce(new ApiError('NOT_FOUND', 'gone'))
    await show(owner, '/collections?tab=filters')
    fireEvent.click(screen.getByRole('button', { name: 'Delete the Reorder soon filter' }))
    fireEvent.click(dialog().getByRole('button', { name: words.filters.deleteFilterConfirm }))
    await settle()
    expect(screen.getByText(words.filters.refused.NOT_FOUND)).toBeTruthy()
  })

  it('lets staff look without changing anything', async () => {
    await show(staff, '/collections?tab=filters')
    expect(screen.queryByRole('button', { name: 'Delete the Fabric filter' })).toBeNull()
    expect(screen.queryByRole('button', { name: words.filters.create })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add a value to Fabric' })).toBeNull()
    expect((screen.getByRole('button', { name: 'Linen (9)' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('the main menu', () => {
  const m = menuApi
  const item = (id: string, collectionId: string, parentId: string | null = null) => ({ id, parentId, kind: 'collection', label: id, collectionId, url: null })
  const saved = { name: 'Main menu', revision: 3, items: [item('m1', 'c1'), item('m2', 'c2'), item('m3', 'c3', 'm2'), item('m4', 'c4')] }

  beforeEach(() => {
    m.loadMenu.mockResolvedValue(saved)
    m.saveMenu.mockResolvedValue(4)
  })

  it('shows the menu nested one level, the hidden collection greyed and left out of both previews', async () => {
    await show(owner, '/collections?tab=menus')
    const items = screen.getAllByRole('listitem').filter((li) => li.classList.contains('df-menu-row'))
    expect(items.map((li) => li.querySelector('.df-menu-label')?.textContent)).toEqual(['Summer edit', 'Men', 'Shirts', 'Staff picks'])
    expect(items[2]?.classList.contains('df-menu-row--kid')).toBe(true)
    expect(within(items[3] as HTMLElement).getByText(words.menus.hiddenNote)).toBeTruthy()
    const desktop = within(screen.getByRole('region', { name: words.menus.desktop }))
    expect(desktop.getByText('Kesari')).toBeTruthy()
    expect(desktop.getByText('Shirts')).toBeTruthy()
    expect(desktop.queryByText('Staff picks')).toBeNull()
    // Home and Shop all before the items, About and Contact after, as the live header draws them (#1481).
    expect(within(screen.getByRole('region', { name: words.menus.phone })).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Home', 'Shop all', 'Summer edit', 'Men', 'Shirts', 'About', 'Contact'])
    expect(desktop.getByText('Home')).toBeTruthy()
    expect(desktop.getByText('Contact')).toBeTruthy()
  })

  it('saves each change at the revision read: add, move, nest, move out and remove', async () => {
    await show(owner, '/collections?tab=menus')
    fireEvent.click(screen.getByRole('button', { name: 'Move Summer edit down' }))
    await settle()
    expect(m.saveMenu).toHaveBeenLastCalledWith(
      [
        { kind: 'collection', label: 'Men', collectionId: 'c2', children: [{ kind: 'collection', label: 'Shirts', collectionId: 'c3' }] },
        { kind: 'collection', label: 'Summer edit', collectionId: 'c1' },
        { kind: 'collection', label: 'Staff picks', collectionId: 'c4' },
      ],
      'Main menu',
      3,
    )
    // Men's block moved as one: Shirts stays under Men; an only child can't move among siblings.
    expect((screen.getByRole('button', { name: 'Move Shirts up' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Move Shirts out' }))
    await settle()
    expect(m.saveMenu).toHaveBeenLastCalledWith(expect.arrayContaining([{ kind: 'collection', label: 'Shirts', collectionId: 'c3' }]), 'Main menu', 4)
    fireEvent.click(screen.getByRole('button', { name: 'Remove Staff picks' }))
    await settle()
    expect(screen.getByText(words.menus.removed)).toBeTruthy()
    expect(m.saveMenu.mock.calls.at(-1)?.[0]).toHaveLength(3)
    fireEvent.change(screen.getByRole('combobox', { name: words.menus.addLabel }), { target: { value: 'c4' } })
    await settle()
    expect((m.saveMenu.mock.calls.at(-1)?.[0] as unknown[]).at(-1)).toEqual({ kind: 'collection', label: 'Staff picks', collectionId: 'c4' })
    expect(screen.getByText(words.menus.added)).toBeTruthy()
  })

  it('says why the add control is disabled when every collection is already in the menu, and says nothing while one is left to add (#1403)', async () => {
    await show(owner, '/collections?tab=menus')
    const add = () => screen.getByRole('combobox', { name: words.menus.addLabel }) as HTMLSelectElement
    expect(add().disabled).toBe(true)
    expect(add().parentElement?.getAttribute('title')).toBe(words.menus.noneToAdd)
    fireEvent.click(screen.getByRole('button', { name: 'Remove Staff picks' }))
    await settle()
    expect(add().disabled).toBe(false)
    expect(add().parentElement?.hasAttribute('title')).toBe(false)
  })

  it('moves what was under a removed item up a level, never under the item above', async () => {
    await show(owner, '/collections?tab=menus')
    fireEvent.click(screen.getByRole('button', { name: 'Remove Men' }))
    await settle()
    expect(m.saveMenu).toHaveBeenLastCalledWith(
      [
        { kind: 'collection', label: 'Summer edit', collectionId: 'c1' },
        { kind: 'collection', label: 'Shirts', collectionId: 'c3' },
        { kind: 'collection', label: 'Staff picks', collectionId: 'c4' },
      ],
      'Main menu',
      3,
    )
  })

  it('shows the fixed links with every visible collection while the menu is empty, as the live header does (#1481)', async () => {
    m.loadMenu.mockResolvedValue({ name: 'Main menu', revision: 1, items: [] })
    await show(owner, '/collections?tab=menus')
    expect(screen.getByText(words.menus.empty)).toBeTruthy()
    const phone = within(screen.getByRole('region', { name: words.menus.phone })).getAllByRole('listitem').map((li) => li.textContent)
    expect(phone.slice(0, 2)).toEqual(['Home', 'Shop all'])
    expect(phone.slice(-2)).toEqual(['About', 'Contact'])
    expect(phone).toContain('Summer edit')
    expect(phone).not.toContain('Staff picks')
  })

  it('shows two items with the same name in both previews, each its own', async () => {
    const link = (id: string, url: string) => ({ id, parentId: null, kind: 'url', label: 'Sale', collectionId: null, url })
    m.loadMenu.mockResolvedValue({ name: 'Main menu', revision: 1, items: [link('l1', 'https://a.example/sale'), link('l2', 'https://b.example/sale')] })
    await show(owner, '/collections?tab=menus')
    expect(within(screen.getByRole('region', { name: words.menus.desktop })).getAllByText('Sale')).toHaveLength(2)
    expect(within(screen.getByRole('region', { name: words.menus.phone })).getAllByRole('listitem')).toHaveLength(6)
    expect(screen.getByText('Link · https://a.example/sale')).toBeTruthy()
  })

  it('won’t nest the first item, and reloads the menu when someone else changed it first', async () => {
    await show(owner, '/collections?tab=menus')
    fireEvent.click(screen.getByRole('button', { name: 'Nest Summer edit under the item above' }))
    expect(m.saveMenu).not.toHaveBeenCalled()
    expect(screen.getByText(words.menus.firstNest)).toBeTruthy()
    // Men has Shirts under it: the menu is one level deep, so it isn't nested, and nothing else moves.
    fireEvent.click(screen.getByRole('button', { name: 'Nest Men under the item above' }))
    expect(m.saveMenu).not.toHaveBeenCalled()
    expect(screen.getByText(words.menus.nestHasKids)).toBeTruthy()
    m.saveMenu.mockRejectedValueOnce(new ApiError('STALE_REVISION', 'stale'))
    fireEvent.click(screen.getByRole('button', { name: 'Nest Staff picks under the item above' }))
    await settle()
    expect(screen.getByText(words.menus.refused.STALE_REVISION)).toBeTruthy()
    expect(m.loadMenu).toHaveBeenCalledTimes(2)
  })

  it('says the menu didn’t load, with a retry, and gives staff no tools', async () => {
    m.loadMenu.mockRejectedValueOnce(new Error('offline'))
    await show(owner, '/collections?tab=menus')
    expect(screen.getByText(words.menus.loadFailed.title)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: words.error.retry }))
    await settle()
    expect(screen.getByRole('heading', { name: words.menus.title })).toBeTruthy()
    cleanup()
    await show(staff, '/collections?tab=menus')
    expect(screen.queryByRole('button', { name: 'Move Men up' })).toBeNull()
    expect(screen.queryByRole('combobox', { name: words.menus.addLabel })).toBeNull()
  })
})
