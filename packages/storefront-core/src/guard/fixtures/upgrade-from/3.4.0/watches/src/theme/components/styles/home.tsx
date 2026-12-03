import { clsx } from 'clsx'

// The home styles' Tailwind classes, by the names the theme's markup uses (storefront ARCHITECTURE §3.4 "Classes").
const sectionBase = clsx('box-border w-[min(100%,1240px)] mx-auto px-4 min-[900px]:px-8')
const focus = clsx('focus-visible:[outline:2px_solid_var(--color-focus)] focus-visible:outline-offset-[3px]')
// On midnight the blue ring is too faint (WCAG 1.4.11), so those controls ring in ivory.
const focusOnDark = clsx('focus-visible:[outline:2px_solid_var(--color-midnight-ink)] focus-visible:outline-offset-[3px]')
const buttonShape = clsx('py-0 px-7 inline-flex min-h-12 items-center justify-center rounded-button text-[12px] font-semibold tracking-[0.18em] uppercase no-underline')
const eyebrowBase = clsx('m-0 text-[12px] font-semibold tracking-[0.24em] uppercase')
const headingBase = clsx('m-0 font-heading font-[var(--heading-weight)] tracking-[var(--heading-spacing)] [text-wrap:balance]')

export const home = {
  actions: clsx('pt-3 flex flex-wrap items-center gap-x-4 gap-y-3'),
  banner: clsx('relative overflow-hidden min-h-90 rounded-card [background:var(--picture)] min-[900px]:min-h-[480px]'),
  bannerCopy: clsx('absolute inset-0 p-6 flex flex-col items-center justify-center gap-y-4 text-center text-midnight-ink'),
  bannerShade: clsx('absolute inset-0 bg-[linear-gradient(0deg,var(--color-shade-85),var(--color-shade-45))]'),
  bannerTitle: clsx(headingBase, 'max-w-[18ch] text-[36px] leading-[1.08] min-[900px]:text-[56px]'),
  buttonDark: clsx(buttonShape, focus, 'mt-2 bg-midnight text-midnight-ink hover:bg-ink-soft'),
  buttonGold: clsx(buttonShape, focusOnDark, 'bg-champagne text-champagne-ink hover:bg-midnight-ink'),
  buttonOutline: clsx(buttonShape, focusOnDark, 'border border-midnight-muted text-midnight-ink hover:border-champagne hover:text-champagne'),
  cell: clsx('min-w-0'),
  centerLink: clsx('self-center inline-flex min-h-11 items-center text-ink text-[12px] font-semibold tracking-[0.18em] uppercase underline underline-offset-[8px] hover:text-accent', focus),
  collection: clsx('min-w-0'),
  collectionImage: clsx('absolute inset-0 block w-full h-full object-cover [transition:transform_700ms_ease] group-hover/coll:scale-[1.05] motion-reduce:[transition:none]'),
  collectionLink: clsx('group/coll flex flex-col items-center gap-y-2 text-ink text-center no-underline', focus),
  collectionMore: clsx('text-accent text-[11px] font-semibold tracking-[0.2em] uppercase'),
  collectionName: clsx('pt-2 font-heading text-[24px] leading-[1.15] wrap-anywhere min-[900px]:text-[28px]'),
  collectionPicture: clsx('relative block w-full aspect-[1/1] overflow-hidden rounded-card border border-line [background:var(--picture-alt)]'),
  collections: clsx('p-0 m-0 grid list-none grid-cols-[repeat(2,minmax(0,1fr))] gap-x-4 gap-y-8 min-[900px]:grid-cols-[repeat(auto-fit,minmax(200px,1fr))] min-[900px]:gap-x-8'),
  cover: clsx('absolute inset-0 block w-full h-full object-cover'),
  craft: clsx('mt-20 bg-midnight text-midnight-ink min-[900px]:mt-28'),
  craftBody: clsx('m-0 max-w-[44ch] text-midnight-muted text-[16px] leading-[1.75]'),
  craftCopy: clsx('flex flex-col items-start gap-y-5'),
  craftInner: clsx(sectionBase, 'py-16 grid items-center gap-y-12 gap-x-16 min-[900px]:py-24 min-[900px]:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]'),
  craftTitle: clsx(headingBase, 'text-[38px] leading-[1.08] min-[900px]:text-[52px]'),
  eyebrow: clsx(eyebrowBase, 'text-accent'),
  grid: clsx('p-0 m-0 grid list-none grid-cols-[repeat(2,minmax(0,1fr))] gap-x-4 gap-y-10 min-[900px]:grid-cols-[repeat(4,minmax(0,1fr))] min-[900px]:gap-x-8 min-[900px]:gap-y-12'),
  head: clsx('flex flex-col items-center gap-y-3 text-center'),
  heading: clsx(headingBase, 'text-[36px] leading-[1.1] min-[900px]:text-[48px]'),
  hero: clsx('bg-midnight text-midnight-ink'),
  heroAccent: clsx('italic text-champagne'),
  heroCopy: clsx('flex flex-col items-start gap-y-5 [order:2] min-[900px]:[order:0]'),
  heroEyebrow: clsx(eyebrowBase, 'text-champagne'),
  heroInner: clsx(sectionBase, 'py-10 grid items-center gap-y-10 gap-x-14 min-[900px]:py-20 min-[900px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]'),
  heroLead: clsx('m-0 max-w-[40ch] text-midnight-muted text-[17px] leading-[1.7] wrap-anywhere'),
  heroPicture: clsx('relative w-full aspect-[3/2] overflow-hidden rounded-card [background:var(--picture)]'),
  heroTitle: clsx(headingBase, 'text-[48px] leading-[1.02] min-[900px]:text-[76px]'),
  mosaic: clsx('relative grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] grid-rows-[auto_auto] gap-3 min-[900px]:gap-4'),
  mosaicLow: clsx('relative col-[2] row-[2] aspect-[3/2] overflow-hidden rounded-card [background:var(--picture)]'),
  mosaicMain: clsx('relative col-[1] row-[1_/_span_2] overflow-hidden rounded-card [background:var(--picture)]'),
  mosaicSide: clsx('relative col-[2] row-[1] aspect-[3/4] overflow-hidden rounded-card [background:var(--picture)]'),
  promise: clsx('py-8 px-6 flex flex-col items-center gap-y-2 text-center'),
  promiseBody: clsx('m-0 max-w-[30ch] text-muted text-[15px]'),
  promiseTitle: clsx(headingBase, 'text-[24px] leading-[1.2]'),
  promises: clsx('p-0 m-0 grid list-none border-y border-line divide-y divide-line min-[900px]:grid-cols-[repeat(3,minmax(0,1fr))] min-[900px]:divide-y-0 min-[900px]:divide-x'),
  rule: clsx('block w-12 h-px bg-accent'),
  section: clsx(sectionBase, 'pt-16 flex flex-col gap-y-10 min-[900px]:pt-24 min-[900px]:gap-y-12'),
  signup: clsx('py-14 px-6 flex flex-col items-center gap-y-4 border border-line bg-surface text-center min-[900px]:py-20'),
  signupBody: clsx('m-0 max-w-[50ch] text-muted text-[16px] leading-[1.7]'),
  signupTitle: clsx(headingBase, 'text-[34px] leading-[1.1] min-[900px]:text-[46px]'),
}
