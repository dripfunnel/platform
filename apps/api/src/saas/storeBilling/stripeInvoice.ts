import type { InvoiceUpsert } from '#db/scoped/storeBilling'
import type { StripeInvoice, StripeRefund } from '#integrations/stripe/index'

const seconds = (s: number) => new Date(s * 1000)

// The merchant's own copy for its Billing screen (DATA-MODEL §7.9): Stripe's lines, a proration's credit below zero.
export const storeInvoiceOf = (storeId: string, invoice: StripeInvoice, refunds: StripeRefund[]): InvoiceUpsert => {
  const refunded = refunds.filter((r) => r.status === 'succeeded').reduce((sum, r) => sum + r.amount, 0)
  const paidAt = invoice.status_transitions?.paid_at
  return {
    storeId,
    stripeInvoiceId: invoice.id,
    number: invoice.number ?? null,
    kind: invoice.billing_reason === 'subscription_update' ? 'proration' : 'subscription',
    status: invoice.status === 'paid' ? (invoice.amount_paid > 0 && refunded >= invoice.amount_paid ? 'refunded' : 'paid') : invoice.status === 'open' ? 'open' : 'void',
    amount: invoice.status === 'paid' ? invoice.amount_paid : invoice.amount_due,
    taxAmount: invoice.tax ?? 0,
    currency: invoice.currency.toUpperCase(),
    issuedAt: seconds(invoice.status_transitions?.finalized_at ?? invoice.created),
    paidAt: paidAt ? seconds(paidAt) : null,
    lines: (invoice.lines?.data ?? []).map((l) => ({
      label: (l.description ?? '').slice(0, 300),
      amount: l.amount ?? 0,
      kind: l.proration ? ((l.amount ?? 0) < 0 ? 'proration_credit' : 'proration_charge') : 'plan',
      periodStart: l.period ? seconds(l.period.start) : null,
      periodEnd: l.period ? seconds(l.period.end) : null,
    })),
  }
}
