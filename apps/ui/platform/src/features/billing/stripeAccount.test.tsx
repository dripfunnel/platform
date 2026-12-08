// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { messages } from '../../messages'
import { StripeAccount } from './StripeAccount'

// Billing › Stripe account (#1943): what the partner sees of its key, and what the console sends when it connects it.
const words = messages.billing.stripe
const account = {
  webhookUrl: 'https://hooks.example/stripe/partner/p1',
  modes: [
    { mode: 'live', connected: false, keyHint: null, checkedAt: null },
    { mode: 'test', connected: true, keyHint: 'sk_test_••••3456', checkedAt: '2026-11-20T10:00:00Z' },
  ],
}
const sent: { query: string; variables?: Record<string, unknown> }[] = []

beforeEach(() => {
  sent.length = 0
  vi.stubGlobal('fetch', (_: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { query: string; variables?: Record<string, unknown> }
    sent.push(body)
    const data = body.query.includes('connectStripeBilling') ? { connectStripeBilling: { ok: true, reason: null } } : { stripeBillingAccount: account }
    return Promise.resolve(new Response(JSON.stringify({ data })))
  })
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the Stripe account', () => {
  it('shows a connected key only as its kind, mode and last four, and the webhook address', async () => {
    render(<StripeAccount mayChange onToast={vi.fn()} />)
    expect(await screen.findByText('sk_test_••••3456')).toBeTruthy()
    expect(screen.getByText(account.webhookUrl)).toBeTruthy()
    expect(screen.getAllByText(words.notConnected)).toHaveLength(1)
  })

  it('sends a key of the chosen mode and the signing secret, and nothing of another mode', async () => {
    const user = userEvent.setup()
    const toast = vi.fn()
    render(<StripeAccount mayChange onToast={toast} />)
    await user.click(await screen.findByRole('button', { name: words.connect }))
    await user.type(screen.getByLabelText(words.fields.secretKey), 'sk_test_AbCdEf123456')
    await user.type(screen.getByLabelText(words.fields.webhookSecret), 'whsec_AbCdEf123456')
    expect(screen.getByText(words.incomplete.replaceAll('{mode}', 'live'))).toBeTruthy()
    await user.clear(screen.getByLabelText(words.fields.secretKey))
    await user.type(screen.getByLabelText(words.fields.secretKey), 'rk_live_AbCdEf123456')
    await user.click(screen.getByRole('button', { name: words.connectCta }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Stripe Live keys connected.'))
    expect(sent.find((s) => s.query.includes('connectStripeBilling'))?.variables).toEqual({ mode: 'live', secretKey: 'rk_live_AbCdEf123456', webhookSecret: 'whsec_AbCdEf123456' })
  })
})
