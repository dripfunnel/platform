// @vitest-environment happy-dom
import { ApiError } from '@dripfunnel/shared/graphql'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { messages } from '../../messages'

// The Products empty state's "Add sample catalog" (CATALOG-DESIGN A4): it waits for the sample, then opens Products, and
// says in place why when it can't. The hand-over after a minute is runSample's, tested with it.

const api = vi.hoisted(() => ({ addSampleCatalog: vi.fn(), loadImport: vi.fn() }))
vi.mock('../../api/shopCategory', () => ({ addSampleCatalog: api.addSampleCatalog }))
vi.mock('../../api/imports', () => ({ loadImport: api.loadImport }))

const { SampleCatalogAction } = await import('./SampleCatalogAction')

const words = messages.sampleCatalog
const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)))

const show = async (strict = false) => {
  const root = createRootRoute({ component: Outlet })
  const start = createRoute({ getParentRoute: () => root, path: '/start', component: () => <SampleCatalogAction /> })
  const products = createRoute({ getParentRoute: () => root, path: '/products', component: () => null })
  const router = createRouter({ routeTree: root.addChildren([start, products]), history: createMemoryHistory({ initialEntries: ['/start'] }) })
  await act(async () => {
    render(strict ? <StrictMode><RouterProvider router={router} /></StrictMode> : <RouterProvider router={router} />)
  })
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: words.add }))
  })
  await settle()
  return router
}

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

describe('Add sample catalog on Products', () => {
  it('opens Products once the sample is in', async () => {
    api.addSampleCatalog.mockResolvedValue('job-7')
    api.loadImport.mockResolvedValue({ id: 'job-7', state: 'done', products: 5, done: 5 })
    const router = await show()
    expect(api.loadImport).toHaveBeenCalledWith('job-7')
    expect(router.state.location.pathname).toBe('/products')
  })

  it('follows the sample under StrictMode, which mounts every screen twice in development', async () => {
    api.addSampleCatalog.mockResolvedValue('job-7')
    api.loadImport.mockResolvedValue({ id: 'job-7', state: 'done', products: 5, done: 5 })
    const router = await show(true)
    expect(api.loadImport).toHaveBeenCalledWith('job-7')
    expect(router.state.location.pathname).toBe('/products')
  })

  it('says why the sample can’t be added, and stays', async () => {
    api.addSampleCatalog.mockRejectedValue(new ApiError('ALREADY_ADDED', 'x'))
    const router = await show()
    expect(screen.getByRole('alert').textContent).toBe(words.refused.ALREADY_ADDED)
    expect((screen.getByRole('button', { name: words.add }) as HTMLButtonElement).disabled).toBe(false)
    expect(router.state.location.pathname).toBe('/start')
  })

  it('says so when the import fails, and stays', async () => {
    api.addSampleCatalog.mockResolvedValue('job-8')
    api.loadImport.mockResolvedValue({ id: 'job-8', state: 'failed', products: 5, done: 0 })
    const router = await show()
    expect(screen.getByRole('alert').textContent).toBe(words.refused.other)
    expect(router.state.location.pathname).toBe('/start')
  })
})
