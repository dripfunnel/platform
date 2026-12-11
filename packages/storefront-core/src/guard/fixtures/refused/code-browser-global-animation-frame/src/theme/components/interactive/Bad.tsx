'use client'

import { useStorefront } from '@shopevy/storefront-core/theme'

export const Bad = () => {
  const { t } = useStorefront()
  const tick = () => requestAnimationFrame(() => undefined)
  return <p>{t('pages.home.title')}</p>
}
