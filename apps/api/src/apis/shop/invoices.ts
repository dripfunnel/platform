import { invoicePath, openInvoice } from '#engine/modules/invoices/index'
import type { ShopContext } from './access'

// `GET /shop-api/invoices/{order}.{expires}.{signature}`: a shopper's GST/VAT invoice, streamed from R2 through the Worker
// to whoever holds an unexpired link, which only the order's own page and confirmation email hand out.

export const isInvoicePath = (pathname: string): boolean => pathname.startsWith(`${invoicePath}/`)

const refusal = (status: number, code: string, message: string) =>
  new Response(JSON.stringify({ errors: [{ message, extensions: { code } }] }), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

export const handleInvoice = async (request: Request, ctx: ShopContext, files: { get: (key: string) => Promise<{ body: ReadableStream } | null> } | null): Promise<Response> => {
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 })
  const url = new URL(request.url)
  const { ip } = ctx.facts
  if (!ip || !(await (ctx.allowDownload ?? (async () => false))(`invoice:${url.hostname}:${ip}`))) return refusal(429, 'RATE_LIMITED', 'Too many tries. Wait a minute and try again.')
  const closed = () => refusal(404, 'LINK_CLOSED', 'This invoice link doesn’t work any more. Open your order to get a new one, or contact the shop.')
  if (!ctx.sql || !ctx.shopper || !ctx.downloadLinks || !files) return closed()
  const file = await openInvoice({ sql: ctx.sql, storeId: ctx.shopper.context.storeId, signer: ctx.downloadLinks, files, now: ctx.now }, url.pathname.slice(invoicePath.length + 1))
  if (!file) return closed()
  return new Response(file.body, {
    headers: {
      'content-type': 'application/pdf',
      'content-length': String(file.bytes),
      'content-disposition': `attachment; filename="${file.filename}"`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'content-security-policy': "default-src 'none'",
    },
  })
}
