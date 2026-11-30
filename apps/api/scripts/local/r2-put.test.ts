import { describe, expect, it } from 'vitest'
import { putRemote } from './r2-put'

const target = { account: 'acct', keyId: 'key', secret: 'secret', bucket: 'storefront-sites-test' }
const answer = (status: number) => new Response(status === 200 ? '' : `<Error><Code>E${status}</Code></Error>`, { status })

const harness = (...replies: (number | 'hang')[]) => {
  const calls: { url: string; headers: Record<string, string> }[] = []
  const waits: number[] = []
  let clock = Date.UTC(2026, 10, 30, 10, 0, 0)
  const fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, headers: init.headers as Record<string, string> })
    const reply = replies[calls.length - 1] ?? 200
    if (reply !== 'hang') return answer(reply)
    return new Promise<Response>((_, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason)))
  }) as typeof globalThis.fetch
  const options = {
    fetch,
    wait: async (ms: number) => void waits.push(ms),
    now: () => new Date((clock += 1_000)),
    timeoutMs: 20,
  }
  return { calls, waits, put: () => putRemote(target, 'templates/1.0.0/themes/a/b c.js', 'body', 'text/javascript', options) }
}

describe('putRemote', () => {
  it('retries a 500 and succeeds on the next try', async () => {
    const { calls, waits, put } = harness(500, 200)
    await put()
    expect(calls).toHaveLength(2)
    expect(waits).toEqual([1_000])
    expect(calls[0]?.url).toBe('https://acct.r2.cloudflarestorage.com/storefront-sites-test/templates/1.0.0/themes/a/b%20c.js')
  })

  it('fails a 403 after one call', async () => {
    const { calls, put } = harness(403)
    await expect(put()).rejects.toThrow(/answered 403/)
    expect(calls).toHaveLength(1)
  })

  it('retries a 429', async () => {
    const { calls, put } = harness(429, 200)
    await put()
    expect(calls).toHaveLength(2)
  })

  it('gives up after four tries, naming the key and the last status', async () => {
    const { calls, waits, put } = harness(500, 502, 500, 503)
    await expect(put()).rejects.toThrow('PUT templates/1.0.0/themes/a/b c.js answered 503')
    expect(calls).toHaveLength(4)
    expect(waits).toEqual([1_000, 2_000, 4_000])
  })

  it('aborts a PUT that hangs and retries it', async () => {
    const { calls, put } = harness('hang', 200)
    await put()
    expect(calls).toHaveLength(2)
  })

  it('signs every try again with a fresh date', async () => {
    const { calls, put } = harness(500, 200)
    await put()
    const [first, second] = calls.map((c) => c.headers)
    expect(first?.['x-amz-date']).not.toBe(second?.['x-amz-date'])
    expect(first?.['authorization']).not.toBe(second?.['authorization'])
  })
})
