import { useStorefront } from '@shopevy/storefront-core/theme'

export const Bad = () => {
  const { t } = useStorefront()

  return <p fetchPriority="high">{t('pages.home.title')}</p>
}
