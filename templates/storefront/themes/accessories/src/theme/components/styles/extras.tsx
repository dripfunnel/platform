import { clsx } from 'clsx'

const focus = 'focus-visible:[outline:2px_solid_var(--color-focus)] focus-visible:outline-offset-[2px]'

// The home page's collection rows and "Shop by category" (`HomeExtras`), the same in every starting theme.
export const extras = {
  band: clsx('pt-10 px-4 flex box-border w-[min(100%,1240px)] flex-col gap-y-4 gap-x-4 mx-auto min-[900px]:pt-14 min-[900px]:px-8'),
  empty: clsx('m-0 text-muted text-[15px]'),
  head: clsx('flex items-baseline justify-between gap-y-3 gap-x-3'),
  range: clsx('p-0 m-0 grid grid-cols-[minmax(0,1fr)] gap-y-4 gap-x-4 list-none min-[700px]:grid-cols-[repeat(2,minmax(0,1fr))] min-[1000px]:grid-cols-[repeat(3,minmax(0,1fr))]'),
  rangeCard: clsx('p-5 border border-line flex flex-col items-start gap-y-3 gap-x-3 rounded-card bg-surface'),
  rangeLink: clsx('flex min-h-9 items-center text-ink-soft no-underline hover:underline', focus),
  rangeLinks: clsx('p-0 m-0 flex flex-col list-none'),
  rangeName: clsx('text-ink font-heading text-[20px] font-[var(--heading-weight)] no-underline [text-transform:var(--heading-case)]', focus),
}
