import { connectStripeBilling, disconnectStripeBilling, loadStripeBilling } from '../../api/stripeBilling'
import { messages } from '../../messages'
import { GatewayAccount, type GatewayAccountProps, type GatewayConfig } from './GatewayAccount'

// Billing › Stripe account (#1943; SAAS §7.5): where the partner's merchants pay a plan in any currency but INR.
const stripe: GatewayConfig<'secretKey' | 'webhookSecret'> = {
  id: 'stripe',
  words: messages.billing.stripe,
  fields: [
    { name: 'secretKey', secret: true, placeholder: (mode) => `sk_${mode}_…` },
    { name: 'webhookSecret', secret: true, placeholder: () => 'whsec_…' },
  ],
  valid: (mode, k) => new RegExp(`^(sk|rk)_${mode}_[A-Za-z0-9]{10,250}$`).test(k.secretKey) && /^whsec_[A-Za-z0-9+/=]{10,200}$/.test(k.webhookSecret),
  load: loadStripeBilling,
  connect: connectStripeBilling,
  disconnect: disconnectStripeBilling,
}

export const StripeAccount = (props: GatewayAccountProps) => <GatewayAccount config={stripe} {...props} />
