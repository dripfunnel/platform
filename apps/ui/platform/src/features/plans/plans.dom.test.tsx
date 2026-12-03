// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Me } from '../../api/me'
import type { PlansPage } from '../../api/plans'
import { Plans } from './Plans'
import { plansPages } from './plansTestData'

afterEach(cleanup)

const owner: Me = { id: 'pu-1', name: 'Maya Ortiz', email: 'maya@northstar.com', role: 'partner-owner', partner: { id: 'p-1', name: 'Northstar Commerce', product: 'Northstar Shops', host: null, state: 'live' } }

describe('the Plans list’s ⋮ menu', () => {
  it('opens on a Live plan and asks to make it the default', async () => {
    const onMakeDefault = vi.fn()
    const page = plansPages['partner-owner']
    const router = createRouter({ routeTree: createRootRoute({ component: () => <Plans me={owner} page={page} forced={null} busy={false} onMakeDefault={onMakeDefault} onReload={() => undefined} /> }), history: createMemoryHistory({ initialEntries: ['/plans'] }) })
    await act(() => router.load())
    render(<RouterProvider router={router} />)
    fireEvent.click(await screen.findByRole('button', { name: 'More actions for Growth' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Make Growth the plan new stores start on' }))
    expect(onMakeDefault).toHaveBeenCalledWith(page.items.find((plan) => plan.id === 'growth'))
    expect(screen.queryByRole('menu')).toBeNull()
  })
})

const renderPlans = async (page: PlansPage) => {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Plans me={owner} page={page} forced={null} busy={false} onMakeDefault={() => undefined} onReload={() => undefined} /> }), history: createMemoryHistory({ initialEntries: ['/plans'] }) })
  await act(() => router.load())
  render(<RouterProvider router={router} />)
}
const listed = () => screen.getAllByRole('link').filter((link) => link.className === 'df-row-title').map((link) => link.textContent)

describe('the Plans list’s tabs (#1880)', () => {
  const page = plansPages['partner-owner']
  const growth = page.items.find((plan) => plan.id === 'growth')
  const withDraft: PlansPage = growth ? { ...page, items: [...page.items, { ...growth, id: 'scale', name: 'Scale', status: 'draft', isDefault: false }] } : page

  it('opens on Live, listing only Live plans, with each tab’s count', async () => {
    await renderPlans(withDraft)
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Live 3', 'Draft 1', 'Retired 1'])
    expect(screen.getByRole('tab', { name: 'Live 3' }).getAttribute('aria-selected')).toBe('true')
    expect(listed()).toEqual(['Starter', 'Growth', 'Pro'])
    expect(window.location.search).toBe('')
  })

  it('shows only Retired plans on Retired, and only Draft plans on Draft', async () => {
    await renderPlans(withDraft)
    fireEvent.click(screen.getByRole('tab', { name: 'Retired 1' }))
    expect(screen.getByRole('tab', { name: 'Retired 1' }).getAttribute('aria-selected')).toBe('true')
    expect(listed()).toEqual(['Basic (2024)'])
    fireEvent.click(screen.getByRole('tab', { name: 'Draft 1' }))
    expect(listed()).toEqual(['Scale'])
  })

  it('moves between tabs with the arrows, Home and End, keeping only the selected tab in the Tab order', async () => {
    await renderPlans(withDraft)
    const tab = (name: string) => screen.getByRole('tab', { name })
    expect(screen.getAllByRole('tab').map((each) => each.tabIndex)).toEqual([0, -1, -1])
    fireEvent.keyDown(tab('Live 3'), { key: 'ArrowRight' })
    expect(tab('Draft 1').getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(tab('Draft 1'))
    expect(listed()).toEqual(['Scale'])
    fireEvent.keyDown(tab('Draft 1'), { key: 'End' })
    expect(document.activeElement).toBe(tab('Retired 1'))
    fireEvent.keyDown(tab('Retired 1'), { key: 'ArrowRight' })
    expect(document.activeElement).toBe(tab('Live 3'))
    fireEvent.keyDown(tab('Live 3'), { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(tab('Retired 1'))
    fireEvent.keyDown(tab('Retired 1'), { key: 'Home' })
    expect(tab('Live 3').getAttribute('aria-selected')).toBe('true')
    expect(screen.getAllByRole('tab').map((each) => each.tabIndex)).toEqual([0, -1, -1])
  })

  it('says so on an empty tab', async () => {
    await renderPlans(page)
    fireEvent.click(screen.getByRole('tab', { name: 'Draft 0' }))
    expect(screen.getByText('No draft plans.')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })
})
