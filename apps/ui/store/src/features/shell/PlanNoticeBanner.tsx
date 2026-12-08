import { Strip } from '@dripfunnel/shared/ui'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { dismissPlanNotice, type PlanNotice } from '../../api/shell'
import { fill, formatCount, formatList, messages, plural } from '../../messages'

const words = messages.shell.banners.planNotice
const settings: Record<string, string> = messages.billing.includes.rows
const areas = ['products', 'staff', 'suppliers', 'riders'] as const

/** The settings a plan change turned on, raised or lowered, as Billing names them; a key it has no words for is left out, as on Billing. */
const named = (keys: readonly string[]) => keys.flatMap((k) => (settings[k] ? [settings[k]] : []))

// The partner's plan change made now (#1942), for an Owner: in the trial-ending banner's family (designs/design.md
// "Banners"), with Choose what to keep only when something was paused. Dismissing hides it for every Owner.
export const PlanNoticeBanner = ({ notice }: { notice: PlanNotice }) => {
  const [dismissed, setDismissed] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  if (dismissed === notice.changedAt) return null
  const paused = areas.filter((a) => notice.paused[a] > 0).map((a) => fill(plural(words.areas[a], notice.paused[a]), { count: formatCount(notice.paused[a]) }))
  const included = named(notice.included)
  const lowered = named(notice.lowered)
  const body = [
    included.length > 0 ? fill(words.included, { settings: formatList(included) }) : null,
    lowered.length > 0 ? fill(words.lowered, { settings: formatList(lowered) }) : null,
    paused.length > 0 ? fill(words.paused, { what: formatList(paused) }) : null,
    failed ? words.failed : null,
  ].filter((s): s is string => s !== null)
  const dismiss = async () => {
    setFailed(false)
    try {
      await dismissPlanNotice()
      setDismissed(notice.changedAt)
    } catch {
      setFailed(true)
    }
  }
  return (
    <Strip
      tone={paused.length > 0 ? 'warning' : 'info'}
      action={
        <>
          {paused.length > 0 && (
            <Link className="df-strip-button" to="/billing/keep">
              {words.action}
            </Link>
          )}
          <button type="button" className="df-strip-button" onClick={() => void dismiss()}>
            {words.dismiss}
          </button>
        </>
      }
    >
      <strong>{fill(words.title, { plan: notice.plan.name })}</strong> {body.join(' ')}
    </Strip>
  )
}
