// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { messages } from '../messages'
import { Cookies } from '../features/profile/Cookies'
import { ConsentBar } from './ConsentBar'
import { chooseTracking, choiceInForce, decide, identifyOnce, offersChoice, trackActivated, trackSignup, resetTrackingForTests, startTracking, type Visit } from './tracking'

const words = messages.trackingConsent
const cookieWords = messages.profile.cookies
const visit = (over: Partial<Visit> = {}): Visit => ({ hostname: 'www.shopevy.com', pathname: '/sign-up', timeZone: 'Asia/Kolkata', choice: null, staffTab: false, ...over })
const loaded = () => [...document.head.querySelectorAll('script[src]')].map((s) => s.getAttribute('src'))
const collector = 'https://funnel-collect.dripfunnel-dev.workers.dev/s.js'
const gtm = 'https://www.googletagmanager.com/gtm.js?id=GTM-MFMTTRCQ'

afterEach(() => {
  cleanup()
  resetTrackingForTests()
  document.head.innerHTML = ''
  localStorage.clear()
  sessionStorage.clear()
  for (const key of ['funnel', 'dataLayer', 'gtag']) Reflect.deleteProperty(window, key)
})

describe('whether a visit is tracked (#1986)', () => {
  it('tracks India at once, by its time zone under either name', () => {
    expect(decide(visit())).toBe('on')
    expect(decide(visit({ timeZone: 'Asia/Calcutta' }))).toBe('on')
  })

  it('asks everyone else, and then follows their choice', () => {
    expect(decide(visit({ timeZone: 'Europe/Berlin' }))).toBe('ask')
    expect(decide(visit({ timeZone: 'Europe/Berlin', choice: 'granted' }))).toBe('on')
    expect(decide(visit({ timeZone: 'Europe/Berlin', choice: 'denied' }))).toBe('off')
    expect(decide(visit({ choice: 'denied' }))).toBe('off')
  })

  it.each(['localhost', 'store.acme.dripfunnel.dev', 'www.shopevy.com.evil.example', 'mystore.dripfunnel.com', 'portal.other-partner.com'])('never tracks %s', (hostname) => {
    expect(decide(visit({ hostname }))).toBe('off')
  })

  it('never tracks a staff support or impersonation tab, nor a reload in it', () => {
    expect(decide(visit({ pathname: '/support/enter' }))).toBe('off')
    expect(decide(visit({ pathname: '/impersonate/enter' }))).toBe('off')
    expect(decide(visit({ pathname: '/home', staffTab: true }))).toBe('off')
  })
})

describe('loading the scripts', () => {
  it('loads the collector with consent granted, and GTM, and queues calls until the collector arrives', () => {
    expect(startTracking(visit())).toBe('on')
    expect(loaded()).toEqual([collector, gtm])
    expect(document.querySelector<HTMLScriptElement>(`script[src="${collector}"]`)?.dataset).toMatchObject({ key: 'pk_gQcRGkglZTWEr8XS', consent: 'granted' })
    window.funnel?.identify('u1')
    expect((window.funnel as unknown as { q: unknown[] }).q).toEqual([['identify', ['u1']]])
  })

  it('loads nothing while it asks, nor for a staff entry, which marks the tab', () => {
    expect(startTracking(visit({ timeZone: 'Europe/Berlin' }))).toBe('ask')
    expect(startTracking(visit({ pathname: '/support/enter' }))).toBe('off')
    expect(loaded()).toEqual([])
    expect('funnel' in window).toBe(false)
    expect(sessionStorage.getItem('df-untracked')).toBe('1')
  })

  it('loads once on Accept, remembers it, and loads nothing on Reject', () => {
    chooseTracking('denied')
    expect(loaded()).toEqual([])
    expect(localStorage.getItem('df-tracking')).toBe('denied')
    chooseTracking('granted')
    chooseTracking('granted')
    expect(loaded()).toEqual([collector, gtm])
    expect(localStorage.getItem('df-tracking')).toBe('granted')
  })
})

describe('the consent bar', () => {
  it('shows only when asking, with Accept and Reject, and goes once chosen', () => {
    const { unmount } = render(<ConsentBar asking={false} />)
    expect(screen.queryByRole('region', { name: words.label })).toBeNull()
    unmount()
    render(<ConsentBar asking />)
    expect(screen.getByRole('region', { name: words.label })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: words.accept }))
    expect(screen.queryByRole('region', { name: words.label })).toBeNull()
    expect(loaded()).toEqual([collector, gtm])
  })

  it('loads nothing when the visitor rejects', () => {
    render(<ConsentBar asking />)
    fireEvent.click(screen.getByRole('button', { name: words.reject }))
    expect(screen.queryByRole('region', { name: words.label })).toBeNull()
    expect(loaded()).toEqual([])
  })
})

describe('changing the choice later (#1986)', () => {
  it('tells an already loaded collector when consent is withdrawn, and when it is given again', () => {
    startTracking(visit())
    const consent = vi.fn()
    window.funnel = { identify: vi.fn(), track: vi.fn(), consent }
    chooseTracking('denied')
    chooseTracking('granted')
    expect(consent.mock.calls).toEqual([['denied'], ['granted']])
    expect(loaded()).toEqual([collector, gtm])
  })

  it('puts GTM’s consent mode to denied on withdrawal, and back on a yes', () => {
    startTracking(visit())
    chooseTracking('denied')
    chooseTracking('granted')
    const updates = ((window as unknown as { dataLayer: unknown[] }).dataLayer).filter((e) => Array.isArray(e) && e[0] === 'consent').map((e) => [...(e as unknown[])])
    const all = (state: string) => ({ ad_storage: state, ad_user_data: state, ad_personalization: state, analytics_storage: state })
    expect(updates).toEqual([['consent', 'update', all('denied')], ['consent', 'update', all('granted')]])
  })

  it('sends no signup, identify or activated once the visitor has said no, with the collector still loaded', () => {
    startTracking(visit())
    const track = vi.fn()
    const identify = vi.fn()
    window.funnel = { identify, track, consent: vi.fn() }
    chooseTracking('denied')
    trackSignup()
    identifyOnce('u1', 'farhan@example.com', 'Growth')
    trackActivated('u1')
    expect(track).not.toHaveBeenCalled()
    expect(identify).not.toHaveBeenCalled()
    chooseTracking('granted')
    identifyOnce('u1', 'farhan@example.com', 'Growth')
    trackActivated('u1')
    expect(identify.mock.calls).toEqual([['u1', { email: 'farhan@example.com', plan: 'Growth' }]])
    expect(track.mock.calls).toEqual([['activated', { feature: 'first_product' }]])
  })

  it('offers the choice on the tracked host only, never in a staff tab, and shows India’s default as Allow', () => {
    expect(offersChoice(visit())).toBe(true)
    expect(offersChoice(visit({ hostname: 'mystore.dripfunnel.com' }))).toBe(false)
    expect(offersChoice(visit({ staffTab: true }))).toBe(false)
    expect(choiceInForce(visit())).toBe('granted')
    expect(choiceInForce(visit({ timeZone: 'Europe/Berlin' }))).toBeNull()
    expect(choiceInForce(visit({ choice: 'denied' }))).toBe('denied')
  })

  it('lets the person change it on My profile', () => {
    const { unmount } = render(<Cookies shown={false} />)
    expect(screen.queryByRole('radiogroup', { name: cookieWords.label })).toBeNull()
    unmount()
    render(<Cookies shown />)
    fireEvent.click(screen.getByRole('radio', { name: cookieWords.granted }))
    expect(loaded()).toEqual([collector, gtm])
    fireEvent.click(screen.getByRole('radio', { name: cookieWords.denied }))
    expect(localStorage.getItem('df-tracking')).toBe('denied')
    expect(screen.getByRole('radio', { name: cookieWords.denied }).getAttribute('aria-checked')).toBe('true')
  })
})
