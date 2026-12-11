import { useStorefront } from '@shopevy/storefront-core/theme'

export const Bad = () => {
  const { t } = useStorefront()
  const words = ['New season', 'Just in']
  return <p>{t('pages.home.title')}</p>
}
