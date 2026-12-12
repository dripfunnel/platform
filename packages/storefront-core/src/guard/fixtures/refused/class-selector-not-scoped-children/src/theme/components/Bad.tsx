import { useStorefront } from '@shopevy/storefront-core/theme'

export const Bad = () => {
  const { t } = useStorefront()

  return <p className="*:p-2">{t('pages.home.title')}</p>
}
