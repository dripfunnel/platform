import { ApiError } from '@dripfunnel/shared/graphql'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { messages } from '../../messages'
import { importRun } from '../imports/importRun'

// "Add sample catalog"'s following (CATALOG-DESIGN K13a), shared by Home's feed and the Products button: the refusal,
// a failed import, the hand-over to the shell's banner after a minute, and no read once the screen has closed.

const api = vi.hoisted(() => ({ addSampleCatalog: vi.fn(), loadImport: vi.fn() }))
vi.mock('../../api/shopCategory', () => ({ addSampleCatalog: api.addSampleCatalog }))
vi.mock('../../api/imports', () => ({ loadImport: api.loadImport }))

const { runSample, sampleFollowMs, sampleMissedReads, sampleWaitMs } = await import('./sampleRun')

const job = (state: string, done = 0) => ({ id: 'job-1', state, products: 5, done })
const open = () => true

beforeEach(() => {
  vi.useFakeTimers()
  api.addSampleCatalog.mockResolvedValue('job-1')
})

afterEach(() => {
  vi.useRealTimers()
  vi.resetAllMocks()
  importRun.set(null)
})

describe('runSample', () => {
  it('words the refusal when the sample can’t start, and reads nothing', async () => {
    api.addSampleCatalog.mockRejectedValue(new ApiError('NO_SAMPLE', 'x'))
    expect(await runSample({ followPastWait: false, alive: open })).toEqual({ kind: 'refused', message: messages.sampleCatalog.refused.NO_SAMPLE })
    expect(api.loadImport).not.toHaveBeenCalled()
  })

  it('reads the import every 1.5 s, telling the caller each read, until it ends', async () => {
    api.loadImport.mockResolvedValueOnce(job('running', 1)).mockResolvedValueOnce(job('running', 3)).mockResolvedValue(job('done', 5))
    const onRead = vi.fn()
    const run = runSample({ followPastWait: false, alive: open, onRead })
    await vi.advanceTimersByTimeAsync(3_000)
    expect(await run).toEqual({ kind: 'ended', job: job('done', 5) })
    expect(onRead.mock.calls.map(([j]) => j.done)).toEqual([1, 3, 5])
    expect(importRun.get()).toBeNull()
  })

  it.each(['failed', 'unreadable'])('says a %s import failed', async (state) => {
    api.loadImport.mockResolvedValue(job(state))
    expect(await runSample({ followPastWait: false, alive: open })).toEqual({ kind: 'failed' })
  })

  it('hands a run still going after a minute to the shell’s banner, and stops there for the Products button', async () => {
    api.loadImport.mockResolvedValue(job('running', 2))
    const onHandOver = vi.fn()
    const run = runSample({ followPastWait: false, alive: open, onHandOver })
    await vi.advanceTimersByTimeAsync(sampleWaitMs + 1_500)
    expect(await run).toEqual({ kind: 'handedOver', job: job('running', 2) })
    expect(importRun.get()).toEqual(job('running', 2))
    expect(onHandOver).toHaveBeenCalledTimes(1)
  })

  it('keeps reading past the hand-over for Home’s feed, handing over only once', async () => {
    api.loadImport.mockResolvedValue(job('running', 2))
    const onHandOver = vi.fn()
    let result: unknown = null
    void runSample({ followPastWait: true, alive: open, onHandOver }).then((r) => (result = r))
    await vi.advanceTimersByTimeAsync(sampleWaitMs + 6_000)
    expect(result).toBeNull()
    expect(onHandOver).toHaveBeenCalledTimes(1)
    api.loadImport.mockResolvedValue(job('done', 5))
    await vi.advanceTimersByTimeAsync(1_500)
    expect(result).toEqual({ kind: 'ended', job: job('done', 5) })
  })

  it('stops reading for Home’s feed at the follow limit, leaving the run to the banner', async () => {
    api.loadImport.mockResolvedValue(job('running', 2))
    const run = runSample({ followPastWait: true, alive: open })
    await vi.advanceTimersByTimeAsync(sampleFollowMs + 3_000)
    expect(await run).toEqual({ kind: 'handedOver', job: job('running', 2) })
    const reads = api.loadImport.mock.calls.length
    await vi.advanceTimersByTimeAsync(60_000)
    expect(api.loadImport).toHaveBeenCalledTimes(reads)
  })

  it('fails the run once the import can’t be read several times in a row', async () => {
    api.loadImport.mockRejectedValue(new Error('down'))
    const run = runSample({ followPastWait: true, alive: open })
    await vi.advanceTimersByTimeAsync(sampleMissedReads * 1_500)
    expect(await run).toEqual({ kind: 'failed' })
    expect(api.loadImport).toHaveBeenCalledTimes(sampleMissedReads)
  })

  it('starts counting failed reads again after one that works', async () => {
    for (let n = 0; n < sampleMissedReads - 1; n++) api.loadImport.mockRejectedValueOnce(new Error('down'))
    api.loadImport.mockResolvedValueOnce(job('running', 1))
    for (let n = 0; n < sampleMissedReads - 1; n++) api.loadImport.mockRejectedValueOnce(new Error('down'))
    api.loadImport.mockResolvedValue(job('done', 5))
    const run = runSample({ followPastWait: true, alive: open })
    await vi.advanceTimersByTimeAsync(2 * sampleMissedReads * 1_500)
    expect(await run).toEqual({ kind: 'ended', job: job('done', 5) })
  })

  it('reads nothing more once the screen has closed', async () => {
    api.loadImport.mockResolvedValue(job('running', 1))
    let alive = true
    const run = runSample({ followPastWait: true, alive: () => alive })
    await vi.advanceTimersByTimeAsync(0)
    expect(api.loadImport).toHaveBeenCalledTimes(1)
    alive = false
    await vi.advanceTimersByTimeAsync(10_000)
    expect(await run).toEqual({ kind: 'stopped' })
    expect(api.loadImport).toHaveBeenCalledTimes(1)
  })
})
