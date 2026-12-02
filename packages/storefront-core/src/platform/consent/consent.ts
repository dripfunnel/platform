export type ConsentChoice = { analytics: boolean; marketing: boolean; at: string }

/** Where the shopper's choice is kept; the publish gate seeds it to visit pages as a shopper who has answered. */
export const consentStorageKey = 'df-consent-v1'
const key = consentStorageKey

/** The shopper's saved choice, or null when they haven't chosen (or storage is unavailable). */
export const readConsent = (): ConsentChoice | null => {
  try {
    const raw = globalThis.localStorage?.getItem(key)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<ConsentChoice>
    return typeof v.analytics === 'boolean' && typeof v.marketing === 'boolean' && typeof v.at === 'string' ? { analytics: v.analytics, marketing: v.marketing, at: v.at } : null
  } catch {
    return null
  }
}

export const writeConsent = (c: Omit<ConsentChoice, 'at'>, now = new Date()): ConsentChoice => {
  const saved = { analytics: c.analytics, marketing: c.marketing, at: now.toISOString() }
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(saved))
  } catch {
    // Unavailable storage: the choice holds for this page, and the banner asks again next time.
  }
  return saved
}

let tracking = false
const trackingListeners = new Set<() => void>()

/** A tracker started on this page; until one does there is nothing to ask consent for (ARCHITECTURE §2.1 `platform/consent`). */
export const trackerStarted = () => {
  if (tracking) return
  tracking = true
  trackingListeners.forEach((l) => l())
}

export const isTracking = () => tracking

export const onTrackerStarted = (listener: () => void) => {
  trackingListeners.add(listener)
  return () => {
    trackingListeners.delete(listener)
  }
}
