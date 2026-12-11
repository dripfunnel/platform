import { Price, useStorefront, type CartLine } from '@dripfunnel/storefront-core/theme'

export const Old = ({ line }: { line: CartLine }) => {
  const { t } = useStorefront()
  return (
    <p>
      {t('pages.home.title')} <Price money={line.total} />
    </p>
  )
}
