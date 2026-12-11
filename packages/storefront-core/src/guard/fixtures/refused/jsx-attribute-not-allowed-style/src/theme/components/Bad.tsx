import { useStorefront } from '@shopevy/storefront-core/theme'

export const Bad = () => {
  const { t } = useStorefront()

  return <p style={{ color: 'red' }}>{t('pages.home.title')}</p>
}
