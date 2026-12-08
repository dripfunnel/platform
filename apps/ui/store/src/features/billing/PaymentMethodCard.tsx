import type { PlanPayments, Subscription } from '../../api/billing'
import { fill, messages } from '../../messages'
import { cardText } from './billingView'

const words = messages.billing.card

// Card that pays for your plan (PortalBilling; #1744, #1943): on a partner's own billing, the card or UPI AutoPay its Razorpay
// or Stripe subscription charges, saved with the first plan payment. Changing it isn't offered yet (decided on #1744).
export const PaymentMethodCard = ({ sub, payments }: { sub: Subscription; payments: PlanPayments }) => {
  const own = sub.collectedBy === 'partner'
  const saved = sub.upiAutoPay ? fill(words.upi, { handle: sub.upiAutoPay }) : sub.card ? cardText(sub.card) : null
  const stripe = payments.provider === 'stripe'
  const note = !own ? words.note : payments.available ? fill(stripe ? words.paidToStripe : words.paidTo, { partner: sub.partnerName }) : fill(words.unavailable, { partner: sub.partnerName })
  return (
    <section className="df-billing-card" aria-labelledby="df-billing-card">
      <h2 id="df-billing-card">{words.title}</h2>
      <p className="df-billing-strong">{saved ?? words.none}</p>
      {payments.mode === 'test' && <p className="df-billing-note">{words.testMode}</p>}
      <p className="df-billing-note">{note}</p>
      {own && payments.available && !saved && <p className="df-billing-note">{stripe ? words.savedWithPlanStripe : words.savedWithPlan}</p>}
    </section>
  )
}
