import { loadImport, type CatalogImport } from '../../api/imports'
import { addSampleCatalog } from '../../api/shopCategory'
import { messages } from '../../messages'
import { importRun, isRunning } from '../imports/importRun'
import { refusalIn } from './refusal'

/** How long a sample is followed in place before the shell's import banner takes it over. */
export const sampleWaitMs = 60_000
const pollMs = 1500

export const sampleRefusal = refusalIn(messages.sampleCatalog.refused)

export type SampleOutcome =
  | { kind: 'refused'; message: string }
  | { kind: 'failed' }
  /** The import finished, or (when not followed past the wait) was handed to the banner. */
  | { kind: 'ended'; job: CatalogImport | null }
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
  let job: CatalogImport | null = null
  let handed = false
  for (;;) {
    if (!alive()) return { kind: 'stopped' }
    job = await loadImport(id).catch(() => job)
    if (!alive()) return { kind: 'stopped' }
    await onRead?.(job)
    if (!alive()) return { kind: 'stopped' }
    if (job?.state === 'failed' || job?.state === 'unreadable') return { kind: 'failed' }
    if (job && job.state !== 'checking' && job.state !== 'running') return { kind: 'ended', job }
    if (!handed && Date.now() > handOver) {
      handed = true
      if (isRunning(job)) importRun.set(job)
      onHandOver?.()
      if (!followPastWait) return { kind: 'ended', job }
    }
    await wait(pollMs)
  }
}
