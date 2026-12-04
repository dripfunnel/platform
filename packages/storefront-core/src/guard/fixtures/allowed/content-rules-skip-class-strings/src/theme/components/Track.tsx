import { clsx } from 'clsx'
import { useStorefront } from '@dripfunnel/storefront-core/theme'

export const Track = ({ wide, open, keys }: { wide: boolean; open: boolean; keys: readonly string[] }) => {
  const { t } = useStorefront()
  return (
    <div className="relative">
      <span aria-hidden="true" className="pointer-events-none absolute top-0 left-0 h-[600px] w-px" />
      <div className={wide ? 'min-w-0 shrink-0 basis-1/2 sm:basis-1/3 2xl:basis-1/5' : `min-w-0 basis-1/2 sm:basis-1/3 ${open ? 'absolute top-0 left-0' : ''}`}>
        <p className={clsx('absolute inset-y-0 left-0 flex w-3/4', { 'top-2 left-2': open })}>{t('pages.home.title')}</p>
        {keys.map((key) => (
          <span key={key} className="min-w-0 basis-1/2 sm:basis-1/3 2xl:basis-1/5">{t('pages.home.lead')}</span>
        ))}
      </div>
    </div>
  )
}
