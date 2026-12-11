import { useStorefront } from '@shopevy/storefront-core/theme'

export const Bad = () => {
  const { t } = useStorefront()

  return <div popover="manual">{t('pages.home.title')}</div>
}
