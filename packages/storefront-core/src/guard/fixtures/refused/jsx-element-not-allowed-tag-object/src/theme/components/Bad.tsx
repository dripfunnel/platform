import { useStorefront } from '@shopevy/storefront-core/theme'

export const Bad = () => {
  const { t } = useStorefront()
  const Tags = { a: 'iframe' } as const
  return <Tags.a />
}
