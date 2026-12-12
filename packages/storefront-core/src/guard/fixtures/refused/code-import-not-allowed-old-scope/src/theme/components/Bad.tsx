import { validateTheme } from '@dripfunnel/storefront-core/guard'
import { useStorefront } from '@shopevy/storefront-core/theme'

export const Bad = () => {
  const { t } = useStorefront()
  return <p data-v={typeof validateTheme}>{t('pages.home.title')}</p>
}
