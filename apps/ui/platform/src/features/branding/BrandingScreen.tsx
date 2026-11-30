import { ConfirmDialog, Toast, useScreenState } from '@dripfunnel/shared/ui'
import { getRouteApi, useNavigate, useRouter } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { publishBranding, uploadBrandFile, type BrandFile } from '../../api/branding'
import { harnessEnabled } from '../../harness'
import { fill, messages } from '../../messages'
import { draftOf, isDirty, publishConsequence, refusalText, type BrandDraft } from './brandDraft'
import { Branding, BrandingError, BrandingLoading } from './Branding'
import type { PreviewDevice, PreviewMode, PreviewScreen } from './BrandPreview'
import { brandingStates } from './brandingHarness'

const brandingRoute = getRouteApi('/_app/branding')
const shellRoute = getRouteApi('/_app')

export const BrandingScreen = () => {
  const branding = brandingRoute.useLoaderData()
  const { tab = 'look' } = brandingRoute.useSearch()
  const { me } = shellRoute.useLoaderData()
  const forced = useScreenState(brandingStates, harnessEnabled)
  const router = useRouter()
  const navigate = useNavigate()
  const original = draftOf(branding)
  const [draft, setDraft] = useState<BrandDraft>(original)
  const [confirming, setConfirming] = useState(forced === 'confirm' && branding.permission.allowed)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState<BrandFile | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [screen, setScreen] = useState<PreviewScreen>('signin')
  const [device, setDevice] = useState<PreviewDevice>('desktop')
  const [mode, setMode] = useState<PreviewMode>('light')
  const clearToast = useCallback(() => setToast(null), [])

  // A newly published look from the loader resets the draft to it.
  const originalKey = JSON.stringify(original)
  useEffect(() => {
    setDraft(JSON.parse(originalKey) as BrandDraft)
  }, [originalKey])

  const publish = () => {
    setConfirming(false)
    setBusy(true)
    publishBranding(draft)
      .then(async (result) => {
        setBusy(false)
        if (!result.ok) return setToast(fill(messages.branding.toasts.refused, { reason: refusalText(result) }))
        setToast(messages.branding.toasts.published)
        await router.invalidate()
      })
      .catch(() => {
        setBusy(false)
        setToast(messages.branding.toasts.failed)
      })
  }

  // The file is stored at once under the partner's prefix; it shows only once the draft is published.
  const upload = (file: BrandFile, picked: File) => {
    setBusy(true)
    setUploading(file)
    void uploadBrandFile(file, picked).then((result) => {
      setBusy(false)
      setUploading(null)
      if (!result.ok && result.code === 'UNAUTHENTICATED') return void navigate({ to: '/sign-in', search: { next: '/branding', outcome: 'expired' } })
      if (!result.ok) return setToast(fill(messages.branding.upload.refused, { reason: messages.branding.upload.codes[result.code] }))
      setDraft((current) => ({ ...current, look: { ...current.look, files: { ...current.look.files, [file]: result.key } } }))
      setToast(fill(messages.branding.upload.done, { file: messages.branding.look.files[file] }))
    })
  }

  return (
    <>
      <Branding
        me={me}
        branding={branding}
        draft={draft}
        original={original}
        tab={tab}
        forced={forced}
        busy={busy}
        uploading={uploading}
        preview={{ screen, device, mode, onScreen: setScreen, onDevice: setDevice, onMode: setMode }}
        onDraft={setDraft}
        onDiscard={() => setDraft(original)}
        onPublish={() => setConfirming(true)}
        onUpload={upload}
        onReload={() => void router.invalidate()}
      />
      <ConfirmDialog
        open={confirming && (isDirty(draft, original) || forced === 'confirm')}
        title={messages.branding.dialog.title}
        target={draft.look.productName}
        consequence={publishConsequence(branding.affects)}
        confirmLabel={messages.branding.dialog.confirm}
        cancelLabel={messages.store.cancel}
        onConfirm={publish}
        onCancel={() => setConfirming(false)}
      />
      <Toast message={toast} onDone={clearToast} />
    </>
  )
}

export const BrandingPending = () => {
  const { me } = brandingRoute.useRouteContext()
  return <BrandingLoading product={me.partner.product} />
}

export const BrandingRouteError = () => {
  const router = useRouter()
  const { me } = brandingRoute.useRouteContext()
  return <BrandingError product={me.partner.product} onRetry={() => void router.invalidate()} />
}
