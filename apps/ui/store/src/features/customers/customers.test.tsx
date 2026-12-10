// @vitest-environment happy-dom
import { ApiError } from '@dripfunnel/shared/graphql'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import type { Customer, CustomerGroup, CustomerOrder, CustomerSummary } from '../../api/customers'
import type { Acting } from '../../api/shell'
import { messages } from '../../messages'
import { addressLineOf, consentOf, customersAccessOf } from './customerView'

// Customers driven as the team would (FIRST-RELEASE §7): who sees what, and what search, groups, tags, notes, consent,
// adding, editing and export send.

const words = messages.customers

const api = vi.hoisted(() => ({
  loadCustomers: vi.fn(),
  loadCustomerCount: vi.fn(),
  loadCustomerGroups: vi.fn(),
  loadCustomer: vi.fn(),
  loadCustomerOrders: vi.fn(),
  addCustomer: vi.fn(),
  updateCustomer: vi.fn(),
  setCustomerTags: vi.fn(),
  setCustomerNote: vi.fn(),
  recordMarketingStop: vi.fn(),
  setCustomerGroups: vi.fn(),
  createGroup: vi.fn(),
  renameGroup: vi.fn(),
  deleteGroup: vi.fn(),
  requestCustomerExport: vi.fn(),
  loadCustomerExport: vi.fn(),
}))
vi.mock('../../api/customers', async (actual) => ({ ...(await actual<typeof import('../../api/customers')>()), ...api }))
const orderApi = vi.hoisted(() => ({ loadStoreTimeZone: vi.fn() }))
vi.mock('../../api/orders', async (actual) => ({ ...(await actual<typeof import('../../api/orders')>()), ...orderApi }))
vi.mock('../../api/stock', async (actual) => ({ ...(await actual<typeof import('../../api/stock')>()), loadStoreCountry: async () => 'IN' }))

const { CustomersPage } = await import('./CustomersPage')

const inr = (amount: string) => [{ amount, currency: 'INR' }]
const ananyaRow: CustomerSummary = { id: 'c1', name: 'Ananya Rao', email: 'ananya@example.in', phone: '+91 98450 12345', city: 'Bengaluru', tags: ['Repeat'], orders: 3, spent: inr('1229100') }
const vikramRow: CustomerSummary = { id: 'c4', name: 'Vikram Shah', email: 'vikram@example.in', phone: null, city: null, tags: [], orders: 0, spent: [] }
const vip: CustomerGroup = { id: 'g1', name: 'VIP', description: null, members: 2 }
const wholesale: CustomerGroup = { id: 'g2', name: 'Wholesale', description: 'Trade prices', members: 1 }

const ananya: Customer = {
  id: 'c1',
  name: 'Ananya Rao',
  email: 'ananya@example.in',
  phone: '+91 98450 12345',
  phoneVerified: false,
  tags: ['Repeat'],
  note: 'Prefers gift wrap',
  consent: { state: 'opted_in', at: '2026-09-27T04:42:00.000Z', source: 'checkout', channels: ['email'] },
  groupIds: ['g1'],
  addresses: [{ id: 'a1', name: 'Ananya Rao', line1: '14 3rd Cross', line2: null, city: 'Bengaluru', region: 'KA', postalCode: '560038', country: 'IN', phone: null, isDefault: true }],
  lastShipTo: null,
  city: 'Bengaluru',
  ordersCount: 3,
  orders: [{ id: 'o1', number: 'KT-1042', placedAt: '2026-10-10T07:30:00.000Z', state: 'placed', paymentState: 'paid', paymentMethod: 'razorpay', fulfilmentState: 'unfulfilled', total: { amount: '579600', currency: 'INR' } }],
  ordersNext: null,
  spent: inr('1229100'),
}

const owner: Acting = { store: { id: 's1', name: 'Kesari Threads' }, role: 'owner', tier: null, seller: null, plan: null, permissions: ['customers.read', 'customers.write', 'customers.export'] }
const staff: Acting = { ...owner, role: 'staff' }
const supplier: Acting = { ...owner, role: 'supplier-member', tier: 'vendor-orders-fulfil', seller: { id: 'v1', name: 'Northwind Textiles' }, permissions: ['orders.read'] }

const show = async (acting: Acting, { readOnly = false, entry = '/customers' } = {}) => {
  const root = createRootRoute({ component: Outlet })
  const app = createRoute({ getParentRoute: () => root, id: '_app', loader: () => ({ acting, state: { readOnly } }), component: Outlet })
  const page = createRoute({ getParentRoute: () => app, path: '/customers', validateSearch: z.object({ customer: z.string().optional() }), component: CustomersPage })
  const order = createRoute({ getParentRoute: () => app, path: '/orders/$orderId', component: () => null })
  const router = createRouter({ routeTree: root.addChildren([app.addChildren([page, order])]), history: createMemoryHistory({ initialEntries: [entry] }) })
  await act(async () => {
    render(<RouterProvider router={router} />)
  })
  await settle()
  return router
}

const settle = (ms = 0) => act(async () => new Promise((resolve) => setTimeout(resolve, ms)))
const detail = () => within(screen.getByRole('region', { name: 'Ananya Rao' }))

beforeEach(() => {
  api.loadCustomers.mockResolvedValue({ rows: [ananyaRow, vikramRow], next: null, previous: null })
  api.loadCustomerCount.mockResolvedValue(2)
  api.loadCustomerGroups.mockResolvedValue([vip, wholesale])
  api.loadCustomer.mockImplementation(async (id: string) => (id === 'c1' ? ananya : { ...ananya, id: 'c4', name: 'Vikram Shah', tags: [], groupIds: [], note: null, orders: [], ordersCount: 0, spent: [], addresses: [], consent: { state: 'not_asked', at: null, source: 'added_by_hand', channels: [] } }))
  orderApi.loadStoreTimeZone.mockResolvedValue('Asia/Kolkata')
  for (const write of [api.updateCustomer, api.setCustomerNote, api.recordMarketingStop, api.setCustomerGroups, api.renameGroup, api.deleteGroup]) write.mockResolvedValue(undefined)
  api.setCustomerTags.mockImplementation(async (_: string, tags: string[]) => tags)
  api.createGroup.mockResolvedValue('g3')
})

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

describe('what Customers works out', () => {
  it('gives the team the list and its changes, Staff included, and a read-only store no changes', () => {
    expect(customersAccessOf(owner, false)).toEqual({ canRead: true, canEdit: true, canExport: true, readOnly: false })
    expect(customersAccessOf(staff, false)).toEqual({ canRead: true, canEdit: true, canExport: true, readOnly: false })
    expect(customersAccessOf(owner, true)).toMatchObject({ canEdit: false, readOnly: true })
    expect(customersAccessOf(supplier, false).canRead).toBe(false)
  })

  it('words consent as the shopper gave it, and what the team may still record', () => {
    expect(consentOf(ananya, 'Asia/Kolkata')).toEqual({ text: words.detail.consent.opted_in, sub: 'Since Sep 27, 2026 · Checkout. Only the shopper can opt in — from checkout or their email.', yes: true })
    expect(consentOf({ ...ananya, consent: { state: 'opted_in', at: '2026-09-27T04:42:00.000Z', source: 'email', channels: ['email', 'sms'] } }, 'UTC').text).toBe(words.detail.consent.opted_in_sms)
    expect(consentOf({ ...ananya, consent: { state: 'stopped', at: '2026-10-01T04:42:00.000Z', source: 'recorded_by_store', channels: [] } }, 'UTC')).toMatchObject({ text: words.detail.consent.stopped, yes: false })
    expect(consentOf({ ...ananya, consent: { state: 'not_asked', at: null, source: 'added_by_hand', channels: [] } }, 'UTC').sub).toBe(words.detail.consent.byHand)
  })

  it('shows the saved default address, else the newest order’s, else none', () => {
    const shipTo = { orderNumber: 'KT-1004', address: { name: 'Ananya Rao', line1: '9 MG Road', line2: null, city: 'Pune', region: null, postalCode: '411001', country: 'IN', phone: null } }
    expect(addressLineOf({ ...ananya, lastShipTo: shipTo })).toBe('14 3rd Cross, Bengaluru, KA 560038, IN')
    expect(addressLineOf({ ...ananya, addresses: [], lastShipTo: shipTo })).toBe('9 MG Road, Pune, 411001, IN (from order KT-1004)')
    expect(addressLineOf({ ...ananya, addresses: [], lastShipTo: null })).toBe(words.detail.noAddress)
  })
})

describe('the Customers screen', () => {
  it('lists everyone with their city, tags, spend and orders, and opens the first with its groups, tags, note and consent', async () => {
    await show(owner)
    expect(screen.getByRole('tab', { name: 'People · 2' }).getAttribute('aria-selected')).toBe('true')
    const rows = within(screen.getByRole('list', { name: words.list.label })).getAllByRole('button')
    expect(rows[0]?.textContent).toContain('Bengaluru · Repeat')
    expect(rows[0]?.textContent).toContain('₹12,291.00')
    expect(rows[0]?.textContent).toContain('3 orders')
    expect(rows[1]?.textContent).toContain('vikram@example.in')
    expect(rows[1]?.textContent).toContain(words.row.noOrders)
    expect(rows[0]?.getAttribute('aria-current')).toBe('true')
    expect(detail().getByText('₹12,291.00 spent')).toBeTruthy()
    expect(detail().getByRole('button', { name: '✓ VIP' }).getAttribute('aria-pressed')).toBe('true')
    expect(detail().getByText(words.detail.consent.opted_in)).toBeTruthy()
    expect(detail().getByRole('link', { name: /KT-1042/ }).getAttribute('href')).toBe('/orders/o1')
    expect(api.loadCustomers).toHaveBeenCalledWith(null, '', {})
    expect(api.loadCustomer).toHaveBeenCalledWith('c1')
  })

  it('lists their orders with status, date, total and payment, and loads older ones on Load more', async () => {
    const older = { id: 'o0', number: 'KT-1001', placedAt: '2026-09-01T07:30:00.000Z', state: 'placed', paymentState: 'pending', paymentMethod: 'cod', fulfilmentState: 'unfulfilled', total: { amount: '59900', currency: 'INR' } }
    api.loadCustomer.mockResolvedValue({ ...ananya, ordersNext: 'cursor-1' })
    api.loadCustomerOrders.mockResolvedValue({ orders: [older], next: null })
    await show(owner)
    const orders = () => within(detail().getByRole('list', { name: words.detail.ordersTitle })).getAllByRole('link')
    expect(orders()[0]?.textContent).toContain('KT-1042')
    expect(orders()[0]?.textContent).toContain('₹5,796.00')
    expect(orders()[0]?.textContent).toContain('paid · Razorpay')
    fireEvent.click(detail().getByRole('button', { name: words.detail.moreOrdersButton }))
    await settle()
    expect(api.loadCustomerOrders).toHaveBeenCalledWith('c1', 'cursor-1')
    expect(orders()[1]?.getAttribute('href')).toBe('/orders/o0')
    expect(orders()[1]?.textContent).toContain('payment pending · Cash on delivery')
    expect(detail().queryByRole('button', { name: words.detail.moreOrdersButton })).toBeNull()
  })

  it('says when older orders don’t load, and keeps Load more to try again', async () => {
    api.loadCustomer.mockResolvedValue({ ...ananya, ordersNext: 'cursor-1' })
    api.loadCustomerOrders.mockRejectedValue(new Error('down'))
    await show(owner)
    fireEvent.click(detail().getByRole('button', { name: words.detail.moreOrdersButton }))
    await settle()
    expect(detail().getByRole('alert').textContent).toBe(words.detail.moreOrdersFailed)
    expect(detail().getByRole('button', { name: words.detail.moreOrdersButton })).toBeTruthy()
    api.loadCustomerOrders.mockResolvedValue({ orders: [{ ...(ananya.orders[0] as CustomerOrder), id: 'o0', number: 'KT-1001' }], next: null })
    fireEvent.click(detail().getByRole('button', { name: words.detail.moreOrdersButton }))
    await settle()
    expect(detail().queryByRole('alert')).toBeNull()
    expect(detail().getByRole('link', { name: /KT-1001/ })).toBeTruthy()
  })

  it('keeps the older orders it loaded when an edit refreshes the customer, showing none twice', async () => {
    const older = { ...(ananya.orders[0] as CustomerOrder), id: 'o0', number: 'KT-1001' }
    api.loadCustomer.mockResolvedValue({ ...ananya, ordersNext: 'cursor-1' })
    api.loadCustomerOrders.mockResolvedValue({ orders: [older], next: null })
    await show(owner)
    fireEvent.click(detail().getByRole('button', { name: words.detail.moreOrdersButton }))
    await settle()
    const numbers = () => within(detail().getByRole('list', { name: words.detail.ordersTitle })).getAllByRole('link').map((a) => a.querySelector('.df-customer-order-number')?.textContent)
    // A fresh array, as every API answer is.
    api.loadCustomer.mockResolvedValue({ ...ananya, tags: [], orders: [...ananya.orders], ordersNext: 'cursor-1' })
    fireEvent.click(detail().getByRole('button', { name: 'Remove tag Repeat' }))
    await settle()
    expect(api.loadCustomer).toHaveBeenCalledTimes(2)
    expect(numbers()).toEqual(['KT-1042', 'KT-1001'])
    // A new order since: the refreshed first page now holds KT-1001 as well.
    api.loadCustomer.mockResolvedValue({ ...ananya, tags: ['Press'], orders: [...ananya.orders, older], ordersNext: 'cursor-2' })
    fireEvent.click(detail().getByRole('button', { name: words.detail.addTag }))
    const dialog = within(screen.getByRole('dialog'))
    fireEvent.change(dialog.getByRole('textbox', { name: words.detail.tag.label }), { target: { value: 'Press' } })
    fireEvent.click(dialog.getByRole('button', { name: words.detail.tag.confirm }))
    await settle()
    expect(numbers()).toEqual(['KT-1042', 'KT-1001'])
  })

  it('shows none of a customer’s older orders in the next one opened, however late their page answers', async () => {
    let answerAnanya: (page: { orders: CustomerOrder[]; next: string | null }) => void = () => undefined
    const vikramOrder = { ...(ananya.orders[0] as CustomerOrder), id: 'v1', number: 'KT-2001' }
    api.loadCustomer.mockImplementation(async (id: string) => (id === 'c1' ? { ...ananya, ordersNext: 'cursor-a' } : { ...ananya, id: 'c4', name: 'Vikram Shah', orders: [vikramOrder], ordersNext: 'cursor-v' }))
    api.loadCustomerOrders.mockImplementation((id: string) => (id === 'c1' ? new Promise((resolve) => (answerAnanya = resolve)) : Promise.resolve({ orders: [], next: null })))
    await show(owner)
    fireEvent.click(detail().getByRole('button', { name: words.detail.moreOrdersButton }))
    await settle()
    expect(detail().getByRole('button', { name: words.detail.loadingOrders })).toBeTruthy()
    fireEvent.click(within(screen.getByRole('list', { name: words.list.label })).getAllByRole('button')[1] as HTMLElement)
    await settle()
    const vikram = () => within(screen.getByRole('region', { name: 'Vikram Shah' }))
    // Vikram's own Load more is ready, not held by Ananya's request.
    expect((vikram().getByRole('button', { name: words.detail.moreOrdersButton }) as HTMLButtonElement).disabled).toBe(false)
    answerAnanya({ orders: [{ ...vikramOrder, id: 'o0', number: 'KT-1001' }], next: null })
    await settle()
    expect(vikram().queryByRole('link', { name: /KT-1001/ })).toBeNull()
    expect(vikram().getByRole('link', { name: /KT-2001/ })).toBeTruthy()
  })

  it('says a customer with no orders has none yet', async () => {
    await show(owner)
    fireEvent.click(within(screen.getByRole('list', { name: words.list.label })).getAllByRole('button')[1] as HTMLElement)
    await settle()
    const vikram = within(screen.getByRole('region', { name: 'Vikram Shah' }))
    expect(vikram.getByText(words.row.noOrders)).toBeTruthy()
    expect(vikram.queryByRole('button', { name: words.detail.moreOrdersButton })).toBeNull()
  })

  it('shows the customer clicked last, whatever order the answers come in', async () => {
    let answerVikram: (c: Customer) => void = () => undefined
    await show(owner)
    api.loadCustomer.mockImplementation((id: string) => (id === 'c4' ? new Promise<Customer>((resolve) => (answerVikram = resolve)) : Promise.resolve(ananya)))
    const rows = () => within(screen.getByRole('list', { name: words.list.label })).getAllByRole('button')
    fireEvent.click(rows()[1] as HTMLElement)
    await settle()
    fireEvent.click(rows()[0] as HTMLElement)
    await settle()
    answerVikram({ ...ananya, id: 'c4', name: 'Vikram Shah' })
    await settle()
    expect(screen.getByRole('region', { name: 'Ananya Rao' })).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Vikram Shah' })).toBeNull()
  })

  it('moves between People and Groups with the arrow keys, Home and End, as the tabs pattern does', async () => {
    await show(owner)
    const people = screen.getByRole('tab', { name: 'People · 2' })
    const groupsTab = screen.getByRole('tab', { name: 'Groups · 2' })
    expect(people.getAttribute('tabindex')).toBe('0')
    expect(groupsTab.getAttribute('tabindex')).toBe('-1')
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(people.id)
    fireEvent.keyDown(people, { key: 'ArrowRight' })
    expect(groupsTab.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(groupsTab)
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(groupsTab.id)
    fireEvent.keyDown(groupsTab, { key: 'Home' })
    expect(people.getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(people, { key: 'ArrowLeft' })
    expect(groupsTab.getAttribute('aria-selected')).toBe('true')
  })

  it('reads the count and groups once, not again for every search', async () => {
    await show(owner)
    fireEvent.change(screen.getByRole('searchbox', { name: words.search.label }), { target: { value: 'rao' } })
    await settle(350)
    expect(api.loadCustomers).toHaveBeenLastCalledWith(null, 'rao', {})
    expect(api.loadCustomerCount).toHaveBeenCalledTimes(1)
    expect(api.loadCustomerGroups).toHaveBeenCalledTimes(1)
  })

  it('searches, filters by a group, and opens the customer a link names', async () => {
    await show(owner, { entry: '/customers?customer=c4' })
    expect(screen.getByRole('region', { name: 'Vikram Shah' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Wholesale · 1' }))
    await settle()
    expect(api.loadCustomers).toHaveBeenLastCalledWith('g2', '', {})
    fireEvent.change(screen.getByRole('searchbox', { name: words.search.label }), { target: { value: 'repeat' } })
    await settle(350)
    expect(api.loadCustomers).toHaveBeenLastCalledWith('g2', 'repeat', {})
  })

  describe('picking a group or searching while a customer is open (#1210)', () => {
    const emptyGroup: CustomerGroup = { id: 'g3', name: 'Cloth store group', members: 0, description: null }
    const edit = () => screen.queryByRole('button', { name: words.detail.edit })
    const answers = (group: string | null, search: string) => {
      if (group === 'g3' || search === 'zzz') return { rows: [], next: null, previous: null }
      if (group === 'g2' || search === 'vik') return { rows: [vikramRow], next: null, previous: null }
      return { rows: [ananyaRow, vikramRow], next: null, previous: null }
    }
    beforeEach(() => {
      api.loadCustomerGroups.mockResolvedValue([vip, wholesale, emptyGroup])
      api.loadCustomers.mockImplementation(async (group: string | null, search: string) => answers(group, search))
    })

    it('says no customers are in an empty group and shows nobody on the right', async () => {
      const router = await show(owner, { entry: '/customers?customer=c4' })
      expect(screen.getByRole('region', { name: 'Vikram Shah' })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Cloth store group · 0' }))
      await settle()
      expect(screen.getByText(words.noneInGroup)).toBeTruthy()
      expect(screen.queryByText(words.noMatch)).toBeNull()
      expect(screen.queryByRole('region', { name: 'Vikram Shah' })).toBeNull()
      expect(edit()).toBeNull()
      expect(router.state.location.search).toEqual({})
    })

    it('opens the first member of a group, never someone outside it', async () => {
      await show(owner, { entry: '/customers?customer=c1' })
      fireEvent.click(screen.getByRole('button', { name: 'Wholesale · 1' }))
      await settle()
      expect(screen.getByRole('region', { name: 'Vikram Shah' })).toBeTruthy()
      expect(screen.queryByRole('region', { name: 'Ananya Rao' })).toBeNull()
    })

    it('opens the first match of a search, and says nobody matches with nothing on the right when there is none', async () => {
      await show(owner, { entry: '/customers?customer=c1' })
      const box = screen.getByRole('searchbox', { name: words.search.label })
      fireEvent.change(box, { target: { value: 'vik' } })
      await settle(350)
      expect(screen.getByRole('region', { name: 'Vikram Shah' })).toBeTruthy()
      expect(screen.queryByRole('region', { name: 'Ananya Rao' })).toBeNull()
      fireEvent.change(box, { target: { value: 'zzz' } })
      await settle(350)
      expect(screen.getByText(words.noMatch)).toBeTruthy()
      expect(screen.queryByText(words.noneInGroup)).toBeNull()
      expect(edit()).toBeNull()
    })

    it('says nobody matches, not that the group is empty, when a search inside a group finds nothing', async () => {
      await show(owner)
      fireEvent.click(screen.getByRole('button', { name: 'Wholesale · 1' }))
      await settle()
      fireEvent.change(screen.getByRole('searchbox', { name: words.search.label }), { target: { value: 'zzz' } })
      await settle(350)
      expect(screen.getByText(words.noMatch)).toBeTruthy()
      expect(screen.queryByText(words.noneInGroup)).toBeNull()
    })

    it('opens the first person of the full list again on Everyone, and still opens whoever is clicked', async () => {
      await show(owner, { entry: '/customers?customer=c4' })
      fireEvent.click(screen.getByRole('button', { name: 'Cloth store group · 0' }))
      await settle()
      fireEvent.click(screen.getByRole('button', { name: words.chips.everyone }))
      await settle()
      expect(screen.getByRole('region', { name: 'Ananya Rao' })).toBeTruthy()
      fireEvent.click(within(screen.getByRole('list', { name: words.list.label })).getAllByRole('button')[1] as HTMLElement)
      await settle()
      expect(screen.getByRole('region', { name: 'Vikram Shah' })).toBeTruthy()
    })
  })

  it('puts a customer in a group and takes them out', async () => {
    await show(owner)
    fireEvent.click(detail().getByRole('button', { name: '+ Wholesale' }))
    await settle()
    expect(api.setCustomerGroups).toHaveBeenCalledWith('c1', ['g1', 'g2'])
    expect(screen.getByText('Ananya Rao added to Wholesale — offers for this group apply to them now')).toBeTruthy()
    fireEvent.click(detail().getByRole('button', { name: '✓ VIP' }))
    await settle()
    expect(api.setCustomerGroups).toHaveBeenLastCalledWith('c1', [])
  })

  it('adds and removes a tag, and saves the team’s note', async () => {
    await show(owner)
    fireEvent.click(detail().getByRole('button', { name: words.detail.addTag }))
    const dialog = within(screen.getByRole('dialog'))
    fireEvent.change(dialog.getByRole('textbox', { name: words.detail.tag.label }), { target: { value: ' Press ' } })
    fireEvent.click(dialog.getByRole('button', { name: words.detail.tag.confirm }))
    await settle()
    expect(api.setCustomerTags).toHaveBeenCalledWith('c1', ['Repeat', 'Press'])
    fireEvent.click(detail().getByRole('button', { name: 'Remove tag Repeat' }))
    await settle()
    expect(api.setCustomerTags).toHaveBeenLastCalledWith('c1', [])
    const note = detail().getByRole('textbox', { name: /^Note/ })
    expect(detail().queryByRole('button', { name: words.detail.saveNote })).toBeNull()
    fireEvent.change(note, { target: { value: 'Prefers gift wrap. Calls first.' } })
    fireEvent.click(detail().getByRole('button', { name: words.detail.saveNote }))
    await settle()
    expect(api.setCustomerNote).toHaveBeenCalledWith('c1', 'Prefers gift wrap. Calls first.')
  })

  it('records that they asked to stop marketing, after saying what it means', async () => {
    await show(owner)
    fireEvent.click(detail().getByRole('button', { name: words.detail.consent.stop }))
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByText(words.detail.consent.stopBody)).toBeTruthy()
    fireEvent.click(dialog.getByRole('button', { name: words.detail.consent.stopConfirm }))
    await settle()
    expect(api.recordMarketingStop).toHaveBeenCalledWith('c1')
    expect(screen.getByText('Recorded — no more marketing to Ananya Rao')).toBeTruthy()
  })

  it('edits their details, the address whole or not at all, and words a refusal', async () => {
    await show(owner)
    fireEvent.click(detail().getByRole('button', { name: words.detail.edit }))
    const form = within(screen.getByRole('region', { name: 'Edit Ananya Rao' }))
    fireEvent.change(form.getByRole('textbox', { name: words.editForm.city }), { target: { value: '' } })
    fireEvent.click(form.getByRole('button', { name: words.editForm.save }))
    expect(form.getByRole('alert').textContent).toBe(words.editForm.addressPartial)
    fireEvent.change(form.getByRole('textbox', { name: words.editForm.city }), { target: { value: 'Mysuru' } })
    fireEvent.change(form.getByRole('textbox', { name: words.editForm.phone }), { target: { value: '+91 90000 00000' } })
    api.updateCustomer.mockRejectedValueOnce(new ApiError('VERIFIED', 'no'))
    fireEvent.click(form.getByRole('button', { name: words.editForm.save }))
    await settle()
    expect(screen.getByText(words.refused.VERIFIED)).toBeTruthy()
    fireEvent.click(form.getByRole('button', { name: words.editForm.save }))
    await settle()
    expect(api.updateCustomer).toHaveBeenLastCalledWith('c1', { name: 'Ananya Rao', phone: '+919000000000', address: { name: 'Ananya Rao', line1: '14 3rd Cross', line2: null, city: 'Mysuru', region: 'KA', postalCode: '560038', country: 'IN' } })
    expect(screen.queryByRole('region', { name: 'Edit Ananya Rao' })).toBeNull()
  })

  describe('fills the address fields with the address the panel shows (#1593)', () => {
    const shipTo = { orderNumber: '1003', address: { name: 'Ananya Rao', line1: '#9 matha', line2: null, city: 'bangalore', region: 'Karnataka', postalCode: '560090', country: 'IN', phone: null } }
    const edit = async (customer: Customer) => {
      api.loadCustomer.mockResolvedValue(customer)
      await show(owner, { entry: '/customers?customer=c1' })
      fireEvent.click(detail().getByRole('button', { name: words.detail.edit }))
      const form = within(screen.getByRole('region', { name: 'Edit Ananya Rao' }))
      const box = (label: string) => form.getByRole<HTMLInputElement>('textbox', { name: new RegExp(label.replace(/[()]/g, '\\$&')) }).value
      return { form, fields: () => [words.editForm.address, words.editForm.line2, words.editForm.city, words.editForm.region, words.editForm.postal, words.editForm.country].map(box) }
    }

    it('the newest order’s when nothing is saved, and Save keeps it as the saved address, a phone-only edit too', async () => {
      const { form, fields } = await edit({ ...ananya, addresses: [], lastShipTo: shipTo })
      expect(fields()).toEqual(['#9 matha', '', 'bangalore', 'Karnataka', '560090', 'IN'])
      fireEvent.change(form.getByRole('textbox', { name: words.editForm.phone }), { target: { value: '+91 90000 00000' } })
      fireEvent.click(form.getByRole('button', { name: words.editForm.save }))
      await settle()
      expect(api.updateCustomer).toHaveBeenCalledWith('c1', { name: 'Ananya Rao', phone: '+919000000000', address: { name: 'Ananya Rao', line1: '#9 matha', line2: null, city: 'bangalore', region: 'Karnataka', postalCode: '560090', country: 'IN' } })
    })

    it('and Cancel changes nothing', async () => {
      const { form } = await edit({ ...ananya, addresses: [], lastShipTo: shipTo })
      fireEvent.click(form.getByRole('button', { name: words.editForm.cancel }))
      expect(api.updateCustomer).not.toHaveBeenCalled()
      expect(detail().getByText(/#9 matha, bangalore, Karnataka 560090, IN \(from order 1003\)/)).toBeTruthy()
    })

    it('the saved one first, and none when there is none', async () => {
      expect((await edit({ ...ananya, lastShipTo: shipTo })).fields()).toEqual(['14 3rd Cross', '', 'Bengaluru', 'KA', '560038', 'IN'])
      cleanup()
      expect((await edit({ ...ananya, addresses: [], lastShipTo: null })).fields()).toEqual(['', '', '', '', '', ''])
    })
  })

  it('says under the field which one a refused edit or add names, and highlights it (#1040)', async () => {
    await show(owner)
    fireEvent.click(detail().getByRole('button', { name: words.detail.edit }))
    const form = within(screen.getByRole('region', { name: 'Edit Ananya Rao' }))
    fireEvent.change(form.getByRole('textbox', { name: words.editForm.phone }), { target: { value: '12' } })
    api.updateCustomer.mockRejectedValueOnce(new ApiError('INVALID_INPUT', 'no', { field: 'phone' }))
    fireEvent.click(form.getByRole('button', { name: words.editForm.save }))
    await settle()
    const phone = form.getByRole('textbox', { name: words.editForm.phone })
    expect(phone.getAttribute('aria-invalid')).toBe('true')
    expect(phone.closest('.df-form-field')?.querySelector('[role="alert"]')?.textContent).toBe(words.phoneInvalid)
    expect(screen.queryByText(words.refused.INVALID_INPUT)).toBeNull()
    expect(form.getByRole('textbox', { name: words.editForm.city }).getAttribute('aria-invalid')).toBeNull()

    api.updateCustomer.mockRejectedValueOnce(new ApiError('INVALID_INPUT', 'no', { field: 'country' }))
    fireEvent.click(form.getByRole('button', { name: words.editForm.save }))
    await settle()
    expect(form.getByRole('textbox', { name: new RegExp(words.editForm.country) }).getAttribute('aria-invalid')).toBe('true')
    expect(form.getByText(words.editForm.countryInvalid)).toBeTruthy()
    expect(phone.getAttribute('aria-invalid')).toBeNull()
    fireEvent.click(form.getByRole('button', { name: words.editForm.cancel }))

    fireEvent.click(screen.getByRole('button', { name: words.add }))
    const add = within(screen.getByRole('region', { name: words.addForm.title }))
    fireEvent.change(add.getByRole('textbox', { name: words.addForm.name }), { target: { value: 'Vikram Shah' } })
    fireEvent.change(add.getByRole('textbox', { name: words.addForm.email }), { target: { value: 'vikram@example.in' } })
    fireEvent.change(add.getByRole('textbox', { name: words.addForm.phone }), { target: { value: '12' } })
    api.addCustomer.mockRejectedValueOnce(new ApiError('INVALID_INPUT', 'no', { field: 'phone' }))
    fireEvent.click(add.getByRole('button', { name: words.addForm.confirm }))
    await settle()
    expect(add.getByRole('textbox', { name: words.addForm.phone }).getAttribute('aria-invalid')).toBe('true')
    expect(add.getByText(words.phoneInvalid)).toBeTruthy()
    expect(screen.queryByText(words.refused.INVALID_INPUT)).toBeNull()
  })

  it('adds a customer by hand, and opens the one already there for that email', async () => {
    api.addCustomer.mockResolvedValue({ id: 'c4', existed: true })
    await show(owner)
    fireEvent.click(screen.getByRole('button', { name: words.add }))
    const form = within(screen.getByRole('region', { name: words.addForm.title }))
    fireEvent.change(form.getByRole('textbox', { name: words.addForm.name }), { target: { value: 'Vikram Shah' } })
    fireEvent.change(form.getByRole('textbox', { name: words.addForm.email }), { target: { value: 'not-an-email' } })
    fireEvent.click(form.getByRole('button', { name: words.addForm.confirm }))
    expect(form.getByRole('alert').textContent).toBe(words.addForm.emailInvalid)
    fireEvent.change(form.getByRole('textbox', { name: words.addForm.email }), { target: { value: 'Vikram@Example.in' } })
    fireEvent.click(form.getByRole('button', { name: words.addForm.confirm }))
    await settle()
    expect(api.addCustomer).toHaveBeenCalledWith('Vikram Shah', 'vikram@example.in', null, null)
    expect(screen.getByText('Vikram Shah is already a customer — opened them')).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Vikram Shah' })).toBeTruthy()
  })

  it('asks for the same address as Edit details, optional as a whole, and sends a full one (#1602)', async () => {
    api.addCustomer.mockResolvedValue({ id: 'c5', existed: false })
    await show(owner)
    fireEvent.click(screen.getByRole('button', { name: words.add }))
    const form = within(screen.getByRole('region', { name: words.addForm.title }))
    const box = (label: string) => form.getByRole('textbox', { name: new RegExp(label.replace(/[()]/g, '\\$&')) })
    for (const label of [words.editForm.address, words.editForm.line2, words.editForm.city, words.editForm.region, words.editForm.postal, words.editForm.country]) expect(box(label)).toBeTruthy()
    fireEvent.change(form.getByRole('textbox', { name: words.addForm.name }), { target: { value: 'Mira Rao' } })
    fireEvent.change(form.getByRole('textbox', { name: words.addForm.email }), { target: { value: 'mira@example.in' } })
    fireEvent.change(box(words.editForm.city), { target: { value: 'Pune' } })
    fireEvent.click(form.getByRole('button', { name: words.addForm.confirm }))
    expect(form.getByRole('alert').textContent).toBe(words.editForm.addressPartial)
    expect(api.addCustomer).not.toHaveBeenCalled()
    fireEvent.change(box(words.editForm.address), { target: { value: '4 Park Rd' } })
    fireEvent.change(box(words.editForm.country), { target: { value: 'India' } })
    fireEvent.click(form.getByRole('button', { name: words.addForm.confirm }))
    expect(form.getByRole('alert').textContent).toBe(words.editForm.countryInvalid)
    fireEvent.change(box(words.editForm.country), { target: { value: 'in' } })
    fireEvent.click(form.getByRole('button', { name: words.addForm.confirm }))
    await settle()
    expect(api.addCustomer).toHaveBeenCalledWith('Mira Rao', 'mira@example.in', null, { name: 'Mira Rao', line1: '4 Park Rd', line2: null, city: 'Pune', region: null, postalCode: null, country: 'IN' })
  })

  it('puts the cursor in the field a refused add names, and words every field the API can name (#1600)', async () => {
    await show(owner)
    fireEvent.click(screen.getByRole('button', { name: words.add }))
    const form = within(screen.getByRole('region', { name: words.addForm.title }))
    fireEvent.change(form.getByRole('textbox', { name: words.addForm.name }), { target: { value: 'Steve Johnson' } })
    fireEvent.change(form.getByRole('textbox', { name: words.addForm.email }), { target: { value: 'name+test@example.com' } })
    const named = [
      { field: 'name', text: words.editForm.nameMissing, input: form.getByRole('textbox', { name: words.addForm.name }) },
      { field: 'email', text: words.addForm.emailInvalid, input: form.getByRole('textbox', { name: words.addForm.email }) },
      { field: 'phone', text: words.phoneInvalid, input: form.getByLabelText(words.addForm.phone) },
    ]
    for (const { field, text, input } of named) {
      screen.getByRole('button', { name: words.addForm.confirm }).focus()
      api.addCustomer.mockRejectedValueOnce(new ApiError('INVALID_INPUT', 'no', { field }))
      fireEvent.click(form.getByRole('button', { name: words.addForm.confirm }))
      await settle()
      expect(form.getByText(text)).toBeTruthy()
      expect(document.activeElement).toBe(input)
    }
    expect(screen.queryByText(words.refused.INVALID_INPUT)).toBeNull()
  })

  it('words a refusal that names no field inside the form, never as the generic toast, on add and on edit (#1600)', async () => {
    await show(owner)
    fireEvent.click(screen.getByRole('button', { name: words.add }))
    const add = within(screen.getByRole('region', { name: words.addForm.title }))
    fireEvent.change(add.getByRole('textbox', { name: words.addForm.name }), { target: { value: 'Steve Johnson' } })
    fireEvent.change(add.getByRole('textbox', { name: words.addForm.email }), { target: { value: 'name+test@example.com' } })
    api.addCustomer.mockRejectedValueOnce(new ApiError('INVALID_INPUT', 'no'))
    fireEvent.click(add.getByRole('button', { name: words.addForm.confirm }))
    await settle()
    expect(add.getByRole('alert').textContent).toBe(words.unnamedRefusal)
    expect(screen.queryByText(words.refused.INVALID_INPUT)).toBeNull()
    fireEvent.click(add.getByRole('button', { name: words.addForm.cancel }))

    fireEvent.click(detail().getByRole('button', { name: words.detail.edit }))
    const edit = within(screen.getByRole('region', { name: 'Edit Ananya Rao' }))
    api.updateCustomer.mockRejectedValueOnce(new ApiError('INVALID_INPUT', 'no'))
    fireEvent.click(edit.getByRole('button', { name: words.editForm.save }))
    await settle()
    expect(edit.getByRole('alert').textContent).toBe(words.unnamedRefusal)
    expect(screen.queryByText(words.refused.INVALID_INPUT)).toBeNull()
  })

  it('names the field a check in the form itself finds wrong, puts the cursor there, and does again on the next press (#1600)', async () => {
    await show(owner)
    fireEvent.click(screen.getByRole('button', { name: words.add }))
    const add = within(screen.getByRole('region', { name: words.addForm.title }))
    const box = (scope: typeof add, label: string) => scope.getByRole('textbox', { name: new RegExp(label.replace(/[()]/g, '\\$&')) }) as HTMLInputElement
    const press = (scope: typeof add, name: string) => fireEvent.click(scope.getByRole('button', { name }))
    const wrongAt = (field: HTMLInputElement, text: string, scope: typeof add) => {
      expect(scope.getByText(text).textContent).toBe(text)
      expect(field.getAttribute('aria-invalid')).toBe('true')
      expect(document.activeElement).toBe(field)
    }

    press(add, words.addForm.confirm)
    wrongAt(box(add, words.addForm.name), words.addForm.nameMissing, add)
    box(add, words.addForm.email).focus()
    press(add, words.addForm.confirm)
    wrongAt(box(add, words.addForm.name), words.addForm.nameMissing, add)

    fireEvent.change(box(add, words.addForm.name), { target: { value: 'Steve Johnson' } })
    fireEvent.change(box(add, words.addForm.email), { target: { value: 'not-an-email' } })
    press(add, words.addForm.confirm)
    wrongAt(box(add, words.addForm.email), words.addForm.emailInvalid, add)

    fireEvent.change(box(add, words.addForm.email), { target: { value: 'steve@example.com' } })
    fireEvent.change(box(add, words.editForm.city), { target: { value: 'Pune' } })
    press(add, words.addForm.confirm)
    wrongAt(box(add, words.editForm.address), words.editForm.addressPartial, add)
    fireEvent.change(box(add, words.editForm.address), { target: { value: '4 Park Rd' } })
    fireEvent.change(box(add, words.editForm.country), { target: { value: 'India' } })
    press(add, words.addForm.confirm)
    wrongAt(box(add, words.editForm.country), words.editForm.countryInvalid, add)
    expect(api.addCustomer).not.toHaveBeenCalled()
    fireEvent.click(add.getByRole('button', { name: words.addForm.cancel }))

    fireEvent.click(detail().getByRole('button', { name: words.detail.edit }))
    const edit = within(screen.getByRole('region', { name: 'Edit Ananya Rao' }))
    fireEvent.change(box(edit, words.editForm.name), { target: { value: ' ' } })
    press(edit, words.editForm.save)
    wrongAt(box(edit, words.editForm.name), words.editForm.nameMissing, edit)
    expect(api.updateCustomer).not.toHaveBeenCalled()
  })

  it('makes, renames and deletes groups, saying who leaves', async () => {
    await show(owner)
    fireEvent.click(screen.getByRole('tab', { name: 'Groups · 2' }))
    const list = within(screen.getByRole('list', { name: words.groups.target }))
    expect(list.getByText('1 person · Trade prices')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: words.groups.add }))
    let dialog = within(screen.getByRole('dialog'))
    fireEvent.change(dialog.getByRole('textbox', { name: words.groups.nameLabel }), { target: { value: 'VIP' } })
    api.createGroup.mockRejectedValueOnce(new ApiError('NAME_TAKEN', 'taken'))
    fireEvent.click(dialog.getByRole('button', { name: words.groups.make }))
    await settle()
    expect(dialog.getByText(words.refused.NAME_TAKEN)).toBeTruthy()
    fireEvent.change(dialog.getByRole('textbox', { name: words.groups.nameLabel }), { target: { value: 'Press' } })
    fireEvent.click(dialog.getByRole('button', { name: words.groups.make }))
    await settle()
    expect(api.createGroup).toHaveBeenLastCalledWith('Press')
    fireEvent.click(within(screen.getByRole('list', { name: words.groups.target })).getAllByRole('button', { name: words.groups.delete })[0] as HTMLElement)
    dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByText('2 people leave the group. Offers for VIP stop applying to them.')).toBeTruthy()
    fireEvent.click(dialog.getByRole('button', { name: words.groups.deleteConfirm }))
    await settle()
    expect(api.deleteGroup).toHaveBeenCalledWith('g1')
    fireEvent.click(within(screen.getByRole('list', { name: words.groups.target })).getAllByRole('button', { name: words.groups.seePeople })[1] as HTMLElement)
    await settle()
    expect(api.loadCustomers).toHaveBeenLastCalledWith('g2', '', {})
  })

  it('shows Staff the spend the API and its export give them (ACCESS §5.1), a read-only store no changes, and a supplier nothing', async () => {
    await show(staff)
    expect(within(screen.getByRole('list', { name: words.list.label })).getAllByRole('button')[0]?.textContent).toContain('₹12,291.00')
    expect(detail().getByText('₹12,291.00 spent')).toBeTruthy()
    cleanup()
    await show(owner, { readOnly: true })
    expect(screen.getByText(words.readOnly)).toBeTruthy()
    expect(screen.queryByRole('button', { name: words.add })).toBeNull()
    expect((detail().getByRole('button', { name: '✓ VIP' }) as HTMLButtonElement).disabled).toBe(true)
    expect(detail().queryByRole('button', { name: words.detail.consent.stop })).toBeNull()
    cleanup()
    api.loadCustomer.mockClear()
    await show(supplier, { entry: '/customers?customer=c1' })
    expect(screen.getByRole('heading', { name: words.denied.title })).toBeTruthy()
    expect(api.loadCustomers).toHaveBeenCalledTimes(2)
    expect(api.loadCustomer).not.toHaveBeenCalled()
  })

  it('greets a new store with its empty state, and shows the error state with a retry', async () => {
    api.loadCustomers.mockResolvedValue({ rows: [], next: null, previous: null })
    api.loadCustomerCount.mockResolvedValue(0)
    await show(owner)
    expect(screen.getByText(words.empty)).toBeTruthy()
    cleanup()
    api.loadCustomers.mockRejectedValueOnce(new Error('offline'))
    await show(owner)
    expect(screen.getByRole('heading', { name: words.error.title })).toBeTruthy()
  })

  it('exports the list as it is searched and filtered', async () => {
    api.requestCustomerExport.mockResolvedValue({ id: 'x2', state: 'preparing', entries: null, url: null, expiresAt: null })
    await show(owner)
    fireEvent.click(screen.getByRole('button', { name: 'VIP · 2' }))
    await settle()
    fireEvent.click(screen.getByRole('button', { name: words.export.button }))
    await settle()
    expect(api.requestCustomerExport).toHaveBeenCalledWith('g1', '')
    expect(screen.getByText(words.export.preparing)).toBeTruthy()
  })
})
