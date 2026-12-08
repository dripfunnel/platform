import { ApiError } from '@dripfunnel/shared/graphql'
import { z } from 'zod'
import { query } from './client'

// Billing › Razorpay account (#1744): the partner's own keys its merchants pay their plan with, live and test. A key comes
// back as "rzp_live_••••AbCd"; the secrets go up once and are never read back. Stripe's account has the same shape (#1943).

const modeSchema = z.enum(['live', 'test'])
export type GatewayMode = z.infer<typeof modeSchema>
export type RazorpayMode = GatewayMode
export const gatewayAccountSchema = z.object({
  webhookUrl: z.string(),
  modes: z.array(z.object({ mode: modeSchema, connected: z.boolean(), keyHint: z.string().nullable(), checkedAt: z.string().nullable() })),
})
export type GatewayAccount = z.infer<typeof gatewayAccountSchema>
export type RazorpayAccount = GatewayAccount

export const razorpayRefusals = ['INVALID_INPUT', 'KEY_REJECTED', 'PROVIDER_UNAVAILABLE', 'NOT_CONFIGURED', 'NOT_FOUND'] as const
export type GatewayRefusal = (typeof razorpayRefusals)[number]
export type RazorpayRefusal = GatewayRefusal
export type GatewayResult = { ok: true } | { ok: false; reason: GatewayRefusal }
export type RazorpayResult = GatewayResult

export const gatewayResultSchema = z.object({ ok: z.boolean(), reason: z.string().nullable() })
export const gatewayResultOf = (r: z.infer<typeof gatewayResultSchema>): GatewayResult => {
  if (r.ok) return { ok: true }
  const known = razorpayRefusals.find((code) => code === r.reason)
  if (!known) throw new ApiError(r.reason ?? 'UNKNOWN', 'The API refused with a code this console does not know.')
  return { ok: false, reason: known }
}

export const loadRazorpay = async (): Promise<RazorpayAccount> =>
  (await query('{ razorpayAccount { webhookUrl modes { mode connected keyHint checkedAt } } }', z.object({ razorpayAccount: gatewayAccountSchema }))).razorpayAccount

export const connectRazorpay = async (mode: RazorpayMode, keys: { keyId: string; keySecret: string; webhookSecret: string }): Promise<RazorpayResult> =>
  gatewayResultOf(
    (
      await query(
        'mutation Connect($mode: String!, $keyId: String!, $keySecret: String!, $webhookSecret: String!) { connectRazorpay(mode: $mode, keyId: $keyId, keySecret: $keySecret, webhookSecret: $webhookSecret) { ok reason } }',
        z.object({ connectRazorpay: gatewayResultSchema }),
        { mode, ...keys },
      )
    ).connectRazorpay,
  )

export const disconnectRazorpay = async (mode: RazorpayMode): Promise<RazorpayResult> =>
  gatewayResultOf((await query('mutation Disconnect($mode: String!) { disconnectRazorpay(mode: $mode) { ok reason } }', z.object({ disconnectRazorpay: gatewayResultSchema }), { mode })).disconnectRazorpay)
