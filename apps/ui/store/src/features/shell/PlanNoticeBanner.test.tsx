// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Acting, PlanNotice, StoreState } from '../../api/shell'
import type { Seat } from '../../nav'

// The partner's plan change made now (#1942): the Owner's banner, Choose what to keep only when something was
// paused, and Dismiss, which asks the API.

const api = vi.hoisted(() => ({ dismissPlanNotice: vi.fn() }))
vi.mock('../../api/shell', async (actual) => ({ ...(await actual<typeof import('../../api/shell')>()), ...api }))

const { StoreBanners } = await import('./StoreBanners')

const owner: Seat = { side: 'merchant', role: 'owner' }
const manager: Seat = { side: 'merchant', role: 'manager' }
const acting: Acting = { store: { id: 's1', name: 'Kesari Threads' }, role: 'owner', tier: null, seller: null, plan: { id: 'p2', name: 'Basic' }, permissions: [] }
const downgrade: PlanNotice = { plan: { id: 'p2', name: 'Basic' }, changedAt: '2026-12-07T09:00:00.000Z', included: [], lowered: ['offers', 'staff'], paused: { products: 0, staff: 2, suppliers: 0, riders: 1 } }
const upgrade: PlanNotice = { plan: { id: 'p3', name: 'Growth' }, changedAt: '2026-12-08T09:00:00.000Z', included: ['offers', 'staff'], lowered: [], paused: { products: 0, staff: 0, suppliers: 0, riders: 0 } }
const state = (planNotice: PlanNotice | null): StoreState => ({ readOnly: false, status: 'active', trialEndsAt: null, pastDueSince: null, provisioning: null, support: null, planNotice })

const show = async (seat: Seat, s: StoreState) => {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <StoreBanners seat={seat} acting={acting} state={s} brand={null} /> }), history: createMemoryHistory({ initialEntries: ['/home'] }) })
  await act(async () => router.load())
  render(<RouterProvider router={router} />)
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)))
}

afterEach(() => {
  cleanup()
  api.dismissPlanNotice.mockReset()
})

describe('the plan-change banner', () => {
  it('tells the Owner the new plan, what is lower and what was paused, with Choose what to keep', async () => {
    await show(owner, state(downgrade))
    expect(screen.getByText('Your store is now on the Basic plan.')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('Now lower or not included: Discount codes and offers and Staff accounts. Paused to fit it: 2 staff accounts and 1 rider.')
    expect(screen.getByRole('link', { name: 'Choose what to keep' }).getAttribute('href')).toBe('/billing/keep')
  })

  it('lists what is newly included on a bigger plan, with no keep link when nothing was paused', async () => {
    await show(owner, state(upgrade))
    expect(screen.getByRole('status').textContent).toContain('Now included or raised: Discount codes and offers and Staff accounts.')
    expect(screen.queryByRole('link', { name: 'Choose what to keep' })).toBeNull()
  })

  it('leaves out a setting this portal has no words for, as Billing does, never showing its raw key', async () => {
    await show(owner, state({ ...upgrade, included: ['offers', 'not_a_known_key'], lowered: ['not_a_known_key'] }))
    const text = screen.getByRole('status').textContent ?? ''
    expect(text).toContain('Now included or raised: Discount codes and offers.')
    expect(text).not.toContain('not_a_known_key')
    expect(text).not.toContain('Now lower')
  })

  it('is never shown to a Manager', async () => {
    await show(manager, state(downgrade))
    expect(screen.queryByText('Your store is now on the Basic plan.')).toBeNull()
  })

  it('goes once Dismiss is answered, and stays with a note when it fails', async () => {
    api.dismissPlanNotice.mockRejectedValueOnce(new Error('offline'))
    await show(owner, state(downgrade))
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Dismiss' })))
    expect(screen.getByRole('status').textContent).toContain('Couldn’t dismiss this. Try again.')
    api.dismissPlanNotice.mockResolvedValueOnce(true)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Dismiss' })))
    expect(api.dismissPlanNotice).toHaveBeenCalledTimes(2)
    expect(screen.queryByText('Your store is now on the Basic plan.')).toBeNull()
  })
})
