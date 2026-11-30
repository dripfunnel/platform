import { useEffect, useId, useState } from 'react'
import { skipFavicon } from '../../api/home'
import { uploadPhoto } from '../../api/productEditor'
import { loadBrand, saveBrand } from '../../api/storefront'
import { messages } from '../../messages'
import { brandFormOf, brandInputOf } from '../storefront/brandDraft'

const words = messages.home.setup.brand

type Which = 'logo' | 'favicon'

export interface BrandStepProps {
  shopName: string
  /** `home.setup.brand`: the brand has both, so the buttons read Change before the brand is read. */
  done: boolean
  /** The favicon was put off for later (`home.setup.brandSkipped`). */
  skipped: boolean
  onDone: () => void
  onSkipped: () => void
}

/**
 * "Add your logo and favicon" on Home's checklist (FIRST-RELEASE §5): uploads into the storefront brand, keeping every
 * other brand field as saved. The brand needs a logo before a favicon; the favicon may be skipped once the logo is in.
 */
export const BrandStep = ({ shopName, done, skipped, onDone, onSkipped }: BrandStepProps) => {
  const id = useId()
  const [busy, setBusy] = useState<Which | 'skip' | null>(null)
  const [added, setAdded] = useState<Record<Which, boolean>>({ logo: done, favicon: done })
  const [failed, setFailed] = useState<string | null>(null)

  // A logo added before (in Site settings, or on an earlier visit) lets the favicon follow at once.
  useEffect(() => {
    let current = true
    loadBrand().then(
      (b) => current && setAdded((a) => ({ logo: a.logo || Boolean(b?.logoAssetId), favicon: a.favicon || Boolean(b?.faviconAssetId) })),
      () => undefined,
    )
    return () => {
      current = false
    }
  }, [])
  useEffect(() => {
    if (added.logo && added.favicon) onDone()
  }, [added, onDone])

  const upload = async (which: Which, file: File) => {
    setBusy(which)
    setFailed(null)
    try {
      const stored = await uploadPhoto(file)
      if (!stored.ok) throw new Error(stored.code)
      const form = brandFormOf(await loadBrand())
      const logoAssetId = which === 'logo' ? stored.assetId : form.logoAssetId
      if (!logoAssetId) throw new Error('NO_LOGO')
      await saveBrand(brandInputOf({ ...form, shopName: form.shopName.trim() || shopName, logoAssetId, ...(which === 'favicon' ? { faviconAssetId: stored.assetId } : {}) }))
      setAdded((a) => ({ ...a, [which]: true }))
    } catch {
      setFailed(words.error)
    } finally {
      setBusy(null)
    }
  }

  const skip = () => {
    setBusy('skip')
    setFailed(null)
    skipFavicon(true).then(onSkipped, () => setFailed(words.skipError)).finally(() => setBusy(null))
  }

  const picker = (which: Which, disabled: boolean) => (
    <label className={`df-button df-home-step-upload${disabled ? ' df-home-step-upload--off' : ''}${added[which] ? '' : ' df-home-step-upload--empty'}`} htmlFor={`${id}-${which}`}>
      {busy === which ? words.uploading : which === 'logo' ? (added.logo ? words.changeLogo : words.logo) : added.favicon ? words.changeFavicon : words.favicon}
      <input
        id={`${id}-${which}`}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon"
        className="df-visually-hidden"
        disabled={disabled || busy !== null}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void upload(which, file)
        }}
      />
    </label>
  )

  const note = [added.logo && words.logoAdded, added.favicon ? words.faviconAdded : skipped && added.logo ? words.faviconSkipped : null, !added.logo && words.faviconAfterLogo].filter(Boolean).join(' · ')
  return (
    <>
      <p className="df-setup-note" role="status">
        {note || words.later}
      </p>
      {failed && (
        <p className="df-setup-alert" role="alert">
          {failed}
        </p>
      )}
      <div className="df-setup-actions">
        {picker('logo', false)}
        {picker('favicon', !added.logo)}
        {added.logo && !added.favicon && !skipped && (
          <button type="button" className="df-setup-skip" disabled={busy !== null} onClick={skip}>
            {words.skip}
          </button>
        )}
      </div>
    </>
  )
}
