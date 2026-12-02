import { isHttps } from '@dripfunnel/shared/format'
import { Icon } from '@dripfunnel/shared/ui'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { harnessSearch } from '../../harness'
import { fill, messages } from '../../messages'
import { chooseRefusal } from '../storefront/overviewView'
import { previewRefusal, publishRefusal } from '../storefront/studioRules'
import type { StorefrontPhase, StorefrontSetup } from './homeView'
import { siteMade } from './homeView'
import { Loader3D } from './Loader3D'

const words = messages.home.setup.storefront
const live = messages.home.setup.live

export interface SiteStep {
  /** Null while the site couldn't be read (`unavailable`). */
  setup: StorefrontSetup | null
  phase: StorefrontPhase
  shopName: string
  /** Why the automatic start, or Try again, didn't make the site. */
  createError: string | null
  onCreate: () => Promise<void>
  onRetry: () => Promise<void>
  /** The draft's signed preview link (PREVIEW §5 step 1). */
  onPreview: () => Promise<string>
  onPublish: () => Promise<void>
  /** Why the last publish didn't go live, in plain words. */
  refused: string | null
  /** The running publish couldn't be read for a while; Check again reads it again. */
  lost: boolean
  onCheckAgain: () => void
}

const useAct = () => {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const act = (work: () => Promise<void>, refusal: (e: unknown) => string) => {
    setBusy(true)
    setError(null)
    work().then(
      () => setBusy(false),
      (e: unknown) => {
        setBusy(false)
        setError(refusal(e))
      },
    )
  }
  return { busy, error, setError, act }
}

/** "See your storefront" (FIRST-RELEASE §5): built for the Owner as soon as it can be, then previewed from Home. */
export const SiteBuildStep = ({ site }: { site: SiteStep }) => {
  const { busy, error, setError, act } = useAct()
  const { setup, phase } = site
  // The tab opens on the click, before the link is signed, so no pop-up blocker stops it; it carries nothing back.
  const preview = () => {
    setError(null)
    const tab = window.open('', '_blank')
    if (tab) tab.opener = null
    site.onPreview().then(
      (link) => {
        if (tab && isHttps(link)) tab.location.href = link
        else tab?.close()
      },
      (e: unknown) => {
        tab?.close()
        setError(previewRefusal(e))
      },
    )
  }

  if (phase === 'locked') return <p className="df-setup-note">{words.locked}</p>
  if (phase === 'unavailable')
    return (
      <>
        {error ? (
          <p className="df-setup-alert" role="alert">
            {error}
          </p>
        ) : (
          <p className="df-setup-note">{words.unavailable}</p>
        )}
        <div className="df-setup-actions">
          <button type="button" className="df-button" disabled={busy} onClick={() => act(site.onRetry, () => words.unavailable)}>
            {words.retry}
          </button>
        </div>
      </>
    )
  if (phase === 'ready' && !setup?.template)
    return (
      <>
        <p className="df-setup-note">{words.noTemplate}</p>
        <div className="df-setup-actions">
          <Link className="df-button df-button--primary" to="/storefront" search={(prev) => ({ ...harnessSearch(prev), tab: 'design' as const })}>
            {words.pickLook}
          </Link>
        </div>
      </>
    )
  const problem = error ?? site.createError
  if (phase === 'failed' || (phase === 'ready' && problem && !busy))
    return (
      <>
        <p className="df-setup-alert" role="alert">
          {problem ?? words.failed}
        </p>
        <div className="df-setup-actions">
          <button type="button" className="df-button df-button--primary" disabled={busy} onClick={() => act(site.onCreate, chooseRefusal)}>
            {words.tryAgain}
          </button>
        </div>
      </>
    )
  if (!siteMade(phase))
    return (
      <>
        <Loader3D variant="build" title={words.building} lines={words.buildingLines} />
        <p className="df-setup-note">{words.buildingNote}</p>
      </>
    )
  if (phase === 'done') return setup?.template ? <p className="df-setup-note">{fill(words.template, { name: setup.template.name })}</p> : null

  const initial = Array.from(site.shopName.trim())[0]?.toUpperCase() ?? ''
  return (
    <div className="df-preview-card">
      <div className="df-preview-browser" aria-hidden="true">
        <div className="df-preview-chrome">
          <i />
          <i />
          <i />
          <span className="df-preview-url">{site.shopName}</span>
        </div>
        <div className="df-preview-page">
          <div className="df-preview-nav">
            <span className="df-preview-logo">{initial}</span>
            <span className="df-preview-links">
              <i />
              <i />
              <i />
            </span>
          </div>
          <div className="df-preview-hero">
            <strong>{site.shopName}</strong>
            <i />
            <b />
          </div>
          <div className="df-preview-grid">
            <i />
            <i />
            <i />
            <i />
          </div>
        </div>
      </div>
      <div className="df-preview-copy">
        <h4>{words.readyTitle}</h4>
        <p>{words.readyBody}</p>
        {setup?.template && <p className="df-setup-note">{fill(words.template, { name: setup.template.name })}</p>}
        {error && (
          <p className="df-setup-alert" role="alert">
            {error}
          </p>
        )}
        <div className="df-setup-actions">
          {setup?.previewReady ? (
            <button type="button" className="df-button df-button--primary" onClick={preview}>
              <Icon name="eye" size={16} /> {words.preview}
              <span className="df-visually-hidden"> {words.opensInNewTab}</span>
            </button>
          ) : (
            <span className="df-setup-note" role="status">
              <span className="df-home-step-spinner" aria-hidden="true" />
              {words.previewGetting}
            </span>
          )}
          <Link className="df-button" to="/storefront" search={(prev) => ({ ...harnessSearch(prev), tab: 'design' as const })}>
            {words.design}
          </Link>
        </div>
      </div>
    </div>
  )
}

/** "Make it live" (FIRST-RELEASE §5): publishes the made site with no confirmation and follows the run on Home. */
export const GoLiveStep = ({ site }: { site: SiteStep }) => {
  const { busy, error, act } = useAct()
  const { setup, phase } = site
  if (!siteMade(phase)) return <p className="df-setup-note">{live.locked}</p>
  if (phase === 'publishing')
    return site.lost ? (
      <>
        <p className="df-setup-note" role="status">
          {live.lost}
        </p>
        <div className="df-setup-actions">
          <button type="button" className="df-button" onClick={site.onCheckAgain}>
            {live.checkAgain}
          </button>
        </div>
      </>
    ) : (
      <>
        <Loader3D variant="launch" title={live.going} lines={live.goingLines} />
        <p className="df-setup-note">{live.goingNote}</p>
      </>
    )
  if (phase === 'done') {
    const host = setup?.host ?? null
    return (
      <div className="df-live-card">
        <span className="df-live-confetti" aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => (
            <i key={i} />
          ))}
        </span>
        <h4>{live.liveTitle}</h4>
        {host && <p>{fill(live.liveAt, { host })}</p>}
        <div className="df-setup-actions">
          {host ? (
            <a className="df-button df-button--primary" href={`https://${host}`} target="_blank" rel="noopener noreferrer">
              {live.viewLive}
              <span className="df-visually-hidden"> {live.opensInNewTab}</span>
            </a>
          ) : (
            <Link className="df-button" to="/storefront" search={(prev) => harnessSearch(prev)}>
              {messages.home.setup.storefront.design}
            </Link>
          )}
        </div>
      </div>
    )
  }
  const problem = error ?? site.refused
  return (
    <>
      <p className="df-setup-note">{live.ready}</p>
      {problem && (
        <p className="df-setup-alert" role="alert">
          {problem}
        </p>
      )}
      <div className="df-setup-actions">
        <button type="button" className="df-button df-button--primary df-live-cta" disabled={busy} onClick={() => act(site.onPublish, publishRefusal)}>
          <Icon name="globe" size={16} /> {busy ? live.starting : live.cta}
        </button>
      </div>
    </>
  )
}
