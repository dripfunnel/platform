// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Me } from '../../api/me'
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
