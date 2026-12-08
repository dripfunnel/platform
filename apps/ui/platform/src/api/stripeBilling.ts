import { z } from 'zod'
import { query } from './client'
import { gatewayAccountSchema, gatewayResultOf, gatewayResultSchema, type GatewayAccount, type GatewayMode, type GatewayResult } from './razorpay'

// Billing › Stripe account (#1943): the partner's own keys its merchants pay a plan in any currency but INR with, live and
// test. A key comes back as "sk_live_••••AbCd"; the secrets go up once and are never read back.

export const loadStripeBilling = async (): Promise<GatewayAccount> =>
  (await query('{ stripeBillingAccount { webhookUrl modes { mode connected keyHint checkedAt } } }', z.object({ stripeBillingAccount: gatewayAccountSchema }))).stripeBillingAccount

export const connectStripeBilling = async (mode: GatewayMode, keys: { secretKey: string; webhookSecret: string }): Promise<GatewayResult> =>
  gatewayResultOf(
    (
      await query(
        'mutation Connect($mode: String!, $secretKey: String!, $webhookSecret: String!) { connectStripeBilling(mode: $mode, secretKey: $secretKey, webhookSecret: $webhookSecret) { ok reason } }',
        z.object({ connectStripeBilling: gatewayResultSchema }),
        { mode, ...keys },
      )
    ).connectStripeBilling,
  )

export const disconnectStripeBilling = async (mode: GatewayMode): Promise<GatewayResult> =>
  gatewayResultOf((await query('mutation Disconnect($mode: String!) { disconnectStripeBilling(mode: $mode) { ok reason } }', z.object({ disconnectStripeBilling: gatewayResultSchema }), { mode })).disconnectStripeBilling)
