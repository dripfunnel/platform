import { loadImport, type CatalogImport } from '../../api/imports'
import { addSampleCatalog } from '../../api/shopCategory'
import { messages } from '../../messages'
import { importRun, isRunning } from '../imports/importRun'
import { refusalIn } from './refusal'

/** How long a sample is followed in place before the shell's import banner takes it over. */
export const sampleWaitMs = 60_000
/** The longest Home's feed reads a run past the hand-over; the banner follows it after that. */
export const sampleFollowMs = 10 * 60_000
/** Reads failing this many times in a row end the run as failed, with Try again. */
export const sampleMissedReads = 8
const pollMs = 1500

export const sampleRefusal = refusalIn(messages.sampleCatalog.refused)

export type SampleOutcome =
  | { kind: 'refused'; message: string }
  | { kind: 'failed' }
  | { kind: 'ended'; job: CatalogImport }
  /** Still going, left to the shell's banner: at the wait for the Products button, at the follow limit for Home's feed. */
  | { kind: 'handedOver'; job: CatalogImport | null }
  | { kind: 'stopped' }

interface SampleFollow {
  /** Called after every read of the import, before deciding whether it ended. */
  onRead?: (job: CatalogImport | null) => Promise<void> | void
  /** Called once when the banner takes the run over. */
  onHandOver?: () => void
  /** Keep reading after the hand-over (Home's feed) rather than stop there (the Products button). */
  followPastWait: boolean
  /** False once the screen that asked has gone. */
  alive: () => boolean
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** "Add sample catalog" (CATALOG-DESIGN A4, K13a): starts the category's sample and follows the import it makes. */
export const runSample = async ({ onRead, onHandOver, followPastWait, alive }: SampleFollow): Promise<SampleOutcome> => {
  let id: string
  try {
    id = await addSampleCatalog()
  } catch (error) {
    return { kind: 'refused', message: sampleRefusal(error) }
  }
  const handOver = Date.now() + sampleWaitMs
  const giveUp = Date.now() + sampleFollowMs
  let job: CatalogImport | null = null
  let handed = false
  let missed = 0
  for (;;) {
    if (!alive()) return { kind: 'stopped' }
    try {
      job = await loadImport(id)
      missed = 0
    } catch {
      missed += 1
    }
    if (missed >= sampleMissedReads) return { kind: 'failed' }
    if (!alive()) return { kind: 'stopped' }
    await onRead?.(job)
    if (!alive()) return { kind: 'stopped' }
    if (job?.state === 'failed' || job?.state === 'unreadable') return { kind: 'failed' }
    if (job && job.state !== 'checking' && job.state !== 'running') return { kind: 'ended', job }
    if (!handed && Date.now() > handOver) {
      handed = true
      if (isRunning(job)) importRun.set(job)
      onHandOver?.()
      if (!followPastWait) return { kind: 'handedOver', job }
    }
    if (Date.now() > giveUp) return { kind: 'handedOver', job }
    await wait(pollMs)
  }
}
