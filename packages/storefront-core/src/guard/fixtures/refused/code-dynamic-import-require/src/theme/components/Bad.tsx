import { useStorefront } from '@shopevy/storefront-core/theme'

export const Bad = () => {
  const { t } = useStorefront()
  const later = () => require('./Shell')
  return <p>{t('pages.home.title')}</p>
}
