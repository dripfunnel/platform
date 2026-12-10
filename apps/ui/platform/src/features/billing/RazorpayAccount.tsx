import { connectRazorpay, disconnectRazorpay, loadRazorpay } from '../../api/razorpay'
import { messages } from '../../messages'
import { GatewayAccount, type GatewayAccountProps, type GatewayConfig } from './GatewayAccount'

// Billing › Razorpay account (#1744): where the partner's merchants pay a plan in INR.
const razorpay: GatewayConfig<'keyId' | 'keySecret' | 'webhookSecret'> = {
  id: 'razorpay',
  words: messages.billing.razorpay,
  fields: [
    { name: 'keyId', secret: false, placeholder: (mode) => `rzp_${mode}_…` },
    { name: 'keySecret', secret: true },
    { name: 'webhookSecret', secret: true },
  ],
  valid: (mode, k) => new RegExp(`^rzp_${mode}_[A-Za-z0-9]{6,40}$`).test(k.keyId) && k.keySecret !== '' && k.webhookSecret !== '',
  load: loadRazorpay,
  connect: connectRazorpay,
  disconnect: disconnectRazorpay,
}

export const RazorpayAccount = (props: GatewayAccountProps) => <GatewayAccount config={razorpay} {...props} />
