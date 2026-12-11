import { useStorefront } from '@shopevy/storefront-core/theme'

export const Bad = () => {
  const { t } = useStorefront()
  let badge = 'New'
  badge = badge + ''
  return <p>{badge}</p>
}
