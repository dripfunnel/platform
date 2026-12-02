import { Toast, useScreenState } from '@dripfunnel/shared/ui'
import { getRouteApi, useRouter } from '@tanstack/react-router'
import { useCallback, useState } from 'react'
import { makeDefaultPlan, type PlanRow } from '../../api/plans'
import { harnessEnabled } from '../../harness'
import { fill, messages } from '../../messages'
import { Plans, PlansError } from './Plans'
import { plansStates } from './plansHarness'

const plansRoute = getRouteApi('/_app/plans')
const shellRoute = getRouteApi('/_app')

export const PlansScreen = () => {
  const page = plansRoute.useLoaderData()
  const { me } = shellRoute.useLoaderData()
  const forced = useScreenState(plansStates, harnessEnabled)
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const clearToast = useCallback(() => setToast(null), [])

  const makeDefault = (plan: PlanRow) => {
    setBusy(true)
    makeDefaultPlan(plan.id)
      .then(async (result) => {
        setBusy(false)
        if (!result.ok) return setToast(fill(messages.plans.toasts.refused, { reason: messages.plans.refused[result.reason] }))
        setToast(fill(messages.plans.toasts.madeDefault, { plan: plan.name }))
        await router.invalidate()
      })
      .catch(() => {
        setBusy(false)
        setToast(messages.plans.toasts.failed)
      })
  }

  return (
    <>
      <Plans me={me} page={page} forced={forced} busy={busy} onMakeDefault={makeDefault} onReload={() => void router.invalidate()} />
      <Toast message={toast} onDone={clearToast} />
    </>
  )
}

export const PlansRouteError = () => {
  const router = useRouter()
  return <PlansError onRetry={() => void router.invalidate()} />
}
