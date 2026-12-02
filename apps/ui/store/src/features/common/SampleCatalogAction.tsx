import { useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { harnessSearch } from '../../harness'
import { messages } from '../../messages'
import { runSample } from './sampleRun'

const words = messages.sampleCatalog

/** "Add sample catalog" (CATALOG-DESIGN A4, K13a): imports the category's sample straight away, then opens Products with it. */
export const SampleCatalogAction = ({ className = 'df-button' }: { className?: string }) => {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const alive = useRef(true)
  // StrictMode mounts twice in development: the second mount must mark the screen alive again.
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const add = async () => {
    setBusy(true)
    setFailure(null)
    // Still going after the wait: the shell's banner follows it to the end (ImportWatcher).
    const outcome = await runSample({ followPastWait: false, alive: () => alive.current })
    if (outcome.kind === 'stopped') return
    if (outcome.kind === 'refused' || outcome.kind === 'failed') {
      setFailure(outcome.kind === 'refused' ? outcome.message : words.refused.other)
      setBusy(false)
      return
    }
    void navigate({ to: '/products', search: (prev) => harnessSearch(prev) })
  }
  return (
    <>
      <button type="button" className={className} disabled={busy} onClick={() => void add()}>
        {busy ? words.adding : words.add}
      </button>
      {failure && (
        <p className="df-sample-failure" role="alert">
          {failure}
        </p>
      )}
    </>
  )
}
