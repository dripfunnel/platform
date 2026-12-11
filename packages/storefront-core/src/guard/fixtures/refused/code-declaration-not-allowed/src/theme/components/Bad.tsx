declare global {
  const shopKey: string
}
import { useStorefront } from '@shopevy/storefront-core/theme'

export const Bad = () => {
  const { t } = useStorefront()
  const n = 1
  return <p>{t('pages.home.title')}</p>
}
