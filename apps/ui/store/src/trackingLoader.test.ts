// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

// index.html's inline loader (#1978): third-party scripts on mystore.dripfunnel.com and nowhere else.
const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8')
const loader = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1] ?? '').find((s) => s.includes('mystore.dripfunnel.com'))

type Funnel = { q: unknown[][]; identify: (id: string) => void }

const runOn = (hostname: string, pathname = '/sign-up') => {
  vi.stubGlobal('location', { hostname, pathname })
  if (!loader) throw new Error('loader script missing from index.html')
  new Function(loader)()
  return [...document.head.querySelectorAll('script[src]')].map((s) => s.getAttribute('src'))
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.head.innerHTML = ''
  sessionStorage.clear()
  for (const key of ['funnel', 'dataLayer', 'gtag']) Reflect.deleteProperty(window, key)
})

describe('the tracking loader', () => {
  it('loads the collector and GTM on mystore.dripfunnel.com, and queues calls until the collector arrives', () => {
    const sources = runOn('mystore.dripfunnel.com')
    expect(sources).toEqual(['https://funnel-collect.dripfunnel-dev.workers.dev/s.js', 'https://www.googletagmanager.com/gtm.js?id=GTM-MFMTTRCQ'])
    const funnel = (window as unknown as { funnel: Funnel }).funnel
    funnel.identify('u1')
    expect(funnel.q).toEqual([['identify', ['u1']]])
  })

  it.each(['localhost', 'store.acme.dripfunnel.dev', 'mystore.dripfunnel.com.evil.example', 'portal.other-partner.com'])('loads nothing and defines no globals on %s', (host) => {
    expect(runOn(host)).toEqual([])
    expect('funnel' in window).toBe(false)
    expect('dataLayer' in window).toBe(false)
  })

  it.each(['/support/enter', '/impersonate/enter'])('loads nothing in a staff tab opened at %s, nor after a reload in it', (path) => {
    expect(runOn('mystore.dripfunnel.com', path)).toEqual([])
    expect(runOn('mystore.dripfunnel.com', '/home')).toEqual([])
    expect('funnel' in window).toBe(false)
  })
})
