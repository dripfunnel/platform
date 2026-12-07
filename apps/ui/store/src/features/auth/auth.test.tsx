import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Invitation } from '../../api/auth'
import type { Brand } from '../../api/brand'
import { setBrand } from '../../brand/current'
import { messages } from '../../messages'
import { AuthFrame } from './AuthFrame'
import { BackupCodes } from './BackupCodes'
import { strength, Terms } from './fields'
import { storeStates } from '../staff-session/StaffSessionRoot'
import { confirmEmailStates, invitationStates, resetStates, signInStates, signUpStates } from './authStates'
import { badInvitationKey, refusalText, roleWords, signupText } from './refusals'
import { SignIn } from './SignIn'
import { SignUp } from './SignUp'

const words = messages.auth

const render = async (element: ReactNode) => {
  const router = createRouter({ routeTree: createRootRoute({ component: () => element }), history: createMemoryHistory({ initialEntries: ['/sign-in'] }) })
  await router.load()
  return renderToString(<RouterProvider router={router} />)
}

describe('refusal words', () => {
  it('counts the tries left only when the API counts them', () => {
    expect(refusalText({ ok: false, code: 'WRONG_CODE' })).toBe(words.secondFactor.wrongPlain)
    expect(refusalText({ ok: false, code: 'WRONG_CODE', triesLeft: 1 })).toContain('1')
    expect(refusalText({ ok: false, code: 'WRONG_CODE', triesLeft: 1 })).not.toBe(refusalText({ ok: false, code: 'WRONG_CODE', triesLeft: 3 }))
  })

  it('words anything it does not know as not connected', () => {
    expect(refusalText({ ok: false, code: 'NOT_CONNECTED' })).toBe(words.notConnected)
    expect(refusalText({ ok: false, code: 'PLAN_LIMIT' })).toBe(words.planLimit)
    expect(refusalText({ ok: false, code: 'INVITATION_USED' })).toBe(words.notConnected)
  })

  it('offers a taken address’s alternatives, and falls back to sign-in’s words', () => {
    expect(signupText({ ok: false, code: 'SUBDOMAIN_TAKEN', suggestions: ['ada-2', 'ada-shop'] })).toContain('ada-shop')
    expect(signupText({ ok: false, code: 'SUBDOMAIN_TAKEN', suggestions: [] })).toBe(words.signup.su3.takenNone)
    expect(signupText({ ok: false, code: 'RATE_LIMITED' })).toBe(words.rateLimited)
  })

  it('picks the inviteBad view by code', () => {
    expect(badInvitationKey({ ok: false, code: 'INVITATION_EXPIRED' })).toBe('expired')
    expect(badInvitationKey({ ok: false, code: 'INVITATION_REPLACED' })).toBe('replaced')
    expect(badInvitationKey({ ok: false, code: 'NOT_CONNECTED' })).toBe('invalid')
  })
})

describe('roleWords', () => {
  const invitation = (role: string, supplier: string | null = null): Invitation => ({ store: 'Northstar', role, supplier, email: 'a@b.co', invitedBy: 'Ada', path: 'new' })

  it('names the merchant role, an unknown role as staff, and a supplier seat by its seller', () => {
    expect(roleWords(invitation('owner')).role).toBe(words.invite.roles.owner)
    expect(roleWords(invitation('something-new')).role).toBe(words.invite.roles.staff)
    expect(roleWords(invitation('supplier-admin', 'Loom & Co')).role).toContain('Loom & Co')
    expect(roleWords(invitation('supplier-admin', 'Loom & Co')).can).toBe(words.invite.can.supplier)
  })
})

describe('strength', () => {
  it('scores length, mixed case, digits, and symbols or extra length', () => {
    expect(strength('')).toBe(0)
    expect(strength('abcdefghij')).toBe(1)
    expect(strength('Abcdefghij')).toBe(2)
    expect(strength('Abcdefghi1')).toBe(3)
    expect(strength('Abcdefgh1!')).toBe(4)
  })
})

describe('the harness states', () => {
  it('never share a name with the staff session’s, which every screen reads too', () => {
    const ours: readonly string[] = [...signInStates, ...signUpStates, ...invitationStates, ...resetStates, ...confirmEmailStates]
    expect(ours.filter((state) => (storeStates as readonly string[]).includes(state))).toEqual([])
  })
})

describe('the screens', () => {
  beforeAll(() => vi.stubGlobal('window', { location: { hostname: 'store.northstar.example', origin: 'https://store.northstar.example' } }))
  afterAll(() => vi.unstubAllGlobals())

  it('signs in with the prototype’s words and a link to sign up', async () => {
    const html = await render(<SignIn next={undefined} />)
    expect(html).toContain(words.signIn.title)
    expect(html).toContain(words.signIn.forgot)
    expect(html).toContain(words.signIn.footLink)
  })

  it('says why the person is back at sign-in', async () => {
    expect(await render(<SignIn next={undefined} note="expired" />)).toContain(words.signIn.expired)
  })

  it('opens on Forgot password when a dead reset link asks for a new one', async () => {
    const html = await render(<SignIn next={undefined} start="forgot" />)
    expect(html).toContain(words.forgot.title)
    expect(html).not.toContain(words.signIn.title)
  })

  it('resumes at the set-up step for a new Owner', async () => {
    const html = await render(<SignIn next="/home" resume={{ step: 'enrol' }} />)
    expect(html).toContain(words.enrol.title)
    expect(html).not.toContain(words.signIn.title)
  })

  it('starts sign-up at the account step of four', async () => {
    const html = await render(<SignUp />)
    expect(html).toContain(words.signup.su1.title)
    expect(html).toContain(words.signup.steps[0])
    expect(html.match(/class="df-on"/g)).toHaveLength(1)
  })

  it('shows each backup code once with a way to keep them', async () => {
    const html = await render(<BackupCodes codes={['abcd-efgh', 'ijkl-mnop']} onDone={() => undefined} />)
    expect(html).toContain('ABCD-EFGH')
    expect(html).toContain('IJKL-MNOP')
    expect(html).toContain(words.codes.download)
  })
})

describe('the partner’s logos', () => {
  const brand = (files: Partial<Brand['files']>): Brand => ({
    productName: 'Northstar Shops',
    primaryColor: '#1B3A5B',
    accentColor: '#2BB673',
    font: null,
    corner: null,
    background: null,
    files: { logoLight: null, logoDark: null, mark: null, favicon: null, ...files },
    supportEmail: null,
    supportUrl: null,
    helpUrl: null,
    termsUrl: null,
    privacyUrl: null,
    poweredBy: true,
    googleSignIn: false,
  })
  const frame = async (b: Brand) => {
    setBrand(b)
    vi.stubGlobal('window', { location: { hostname: 'store.example.com' } })
    try {
      return await render(<AuthFrame panel="in" title="t" sub="s" />)
    } finally {
      vi.unstubAllGlobals()
      setBrand(null)
    }
  }

  it('draws the dark-background logo on the panel and the light one on the phone', async () => {
    const html = await frame(brand({ logoLight: '/api/brand/logo-light', logoDark: '/api/brand/logo-dark' }))
    expect(html).toContain('src="/api/brand/logo-dark"')
    expect(html).toContain('src="/api/brand/logo-light"')
  })

  it('falls back to the mark, then to the initial', async () => {
    expect(await frame(brand({ mark: '/api/brand/mark' }))).toContain('src="/api/brand/mark"')
    const plain = await frame(brand({}))
    expect(plain).not.toContain('<img')
    expect(plain).toContain('>N</span>')
  })
})

describe('the legal links', () => {
  const brand = (urls: Partial<Pick<Brand, 'helpUrl' | 'termsUrl' | 'privacyUrl'>>): Brand => ({
    productName: 'Northstar Shops',
    primaryColor: '#1B3A5B',
    accentColor: '#2BB673',
    font: null,
    corner: null,
    background: null,
    files: { logoLight: null, logoDark: null, mark: null, favicon: null },
    supportEmail: 'help@northstar.shop',
    supportUrl: 'https://northstar.shop/support',
    helpUrl: null,
    termsUrl: null,
    privacyUrl: null,
    poweredBy: true,
    googleSignIn: false,
    ...urls,
  })
  const show = async (b: Brand | null, view = <AuthFrame panel="in" title="t" sub="s" />) => {
    setBrand(b)
    vi.stubGlobal('window', { location: { hostname: 'store.example.com' } })
    try {
      return await render(view)
    } finally {
      vi.unstubAllGlobals()
      setBrand(null)
    }
  }
  const footer = (html: string) => /<footer class="df-portal-auth-legal">(.*?)<\/footer>/s.exec(html)?.[1] ?? ''
  const all = { privacyUrl: 'https://northstar.shop/privacy', termsUrl: 'https://northstar.shop/terms', helpUrl: 'https://help.northstar.shop/shops' }

  it('opens the partner’s privacy, terms and help pages in a new tab, on the panel and in the footer', async () => {
    const html = await show(brand(all))
    const legal = footer(html)
    expect(legal).toContain('<a href="https://northstar.shop/privacy" target="_blank" rel="noopener noreferrer">Privacy')
    expect(legal).toContain('<a href="https://northstar.shop/terms" target="_blank" rel="noopener noreferrer">Terms')
    expect(legal).toContain('<a href="https://help.northstar.shop/shops" target="_blank" rel="noopener noreferrer">Help')
    for (const url of Object.values(all)) expect(html.split(`href="${url}"`)).toHaveLength(3)
    expect(html).not.toContain('dripfunnel.ai/')
  })

  it('leaves out each page the partner set no link for, with its separator', async () => {
    const html = await show(brand({ termsUrl: all.termsUrl }))
    const legal = footer(html)
    expect(legal).toContain('Terms')
    expect(legal).not.toContain('Privacy')
    expect(legal).not.toContain('Help')
    expect(legal).not.toContain('·')
    expect(html).not.toContain('northstar.shop/support')
  })

  it('shows no legal links when there is no partner look at all', async () => {
    const html = await show(null)
    expect(footer(html)).toBe('')
    expect(html).not.toContain('Privacy')
  })

  it('links the agreement’s Terms and Privacy policy to the partner’s pages, naming one without a page as text', async () => {
    const agree = <Terms before="By creating a store you agree to the " after="." />
    expect(await show(brand(all), agree)).toContain('<a href="https://northstar.shop/terms" target="_blank" rel="noopener noreferrer">Terms')
    const half = await show(brand({ termsUrl: all.termsUrl }), agree)
    expect(half).toContain('href="https://northstar.shop/terms"')
    expect(half.replaceAll('<!-- -->', '')).toContain(' and Privacy policy.')
    expect(half.match(/<a /g)).toHaveLength(1)
  })
})
