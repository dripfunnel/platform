import { createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { amzDate, authorization } from '#integrations/ses/sigv4'

export type R2Target = { account: string; keyId: string; secret: string; bucket: string }
type Options = { fetch?: typeof fetch; wait?: (ms: number) => Promise<void>; now?: () => Date; timeoutMs?: number }

const tries = 4
const retryable = (status: number) => status >= 500 || status === 429

export const sha256Hex = (body: string | Uint8Array) => createHash('sha256').update(body).digest('hex')

// AGENTS.md Reliability: a timeout per PUT, and transient R2 errors retried with backoff (#1786).
export const putRemote = async (t: R2Target, key: string, body: string | Uint8Array<ArrayBuffer>, contentType: string, options: Options = {}) => {
  const { fetch: send = fetch, wait = sleep, now = () => new Date(), timeoutMs = 30_000 } = options
  const host = `${t.account}.r2.cloudflarestorage.com`
  const path = `/${t.bucket}/${key.split('/').map(encodeURIComponent).join('/')}`
  for (let attempt = 1; ; attempt++) {
    // Signed per try: the signature covers x-amz-date.
    const headers = { host, 'content-type': contentType, 'x-amz-content-sha256': sha256Hex(body), 'x-amz-date': amzDate(now()) }
    const signed = await authorization({ accessKeyId: t.keyId, secretAccessKey: t.secret, region: 'auto', service: 's3' }, { method: 'PUT', path, headers, body })
    const response = await send(`https://${host}${path}`, { method: 'PUT', headers: { ...headers, authorization: signed }, body, signal: AbortSignal.timeout(timeoutMs) }).catch(
      (error: unknown) => error,
    )
    if (response instanceof Response && response.ok) return
    const failure =
      response instanceof Response
        ? `PUT ${key} answered ${response.status}: ${(await response.text()).slice(0, 300)}`
        : `PUT ${key} failed: ${response instanceof Error ? response.message : String(response)}`
    if (attempt === tries || (response instanceof Response && !retryable(response.status))) throw new Error(failure)
    await wait(1_000 * 2 ** (attempt - 1))
  }
}
