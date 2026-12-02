import { clsx } from 'clsx'

// The home styles' Tailwind classes, by the names the theme's markup uses (storefront ARCHITECTURE §3.4 "Classes").
const sectionBase = clsx('box-border w-[min(100%,1320px)] mx-auto px-4 min-[900px]:px-10')
const focus = clsx('focus-visible:[outline:2px_solid_var(--color-focus)] focus-visible:outline-offset-[3px]')
// On espresso the blue ring is too faint (WCAG 1.4.11), so those controls ring in cream.
const focusOnDark = clsx('focus-visible:[outline:2px_solid_var(--color-bg)] focus-visible:outline-offset-[3px]')
const buttonShape = clsx('py-0 px-6 inline-flex min-h-12 items-center justify-center gap-x-2 rounded-button text-[14px] font-bold tracking-[0.08em] uppercase no-underline')
const eyebrowBase = clsx('m-0 text-[13px] font-semibold tracking-[0.2em] uppercase')
const headingBase = clsx('m-0 font-heading font-[var(--heading-weight)] tracking-[var(--heading-spacing)] [text-wrap:balance]')

export const home = {
  actions: clsx('pt-2 flex flex-wrap items-center gap-3'),
  arrow: clsx('w-4 h-4 shrink-0 [fill:none] [stroke:currentcolor] [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2.2]'),
  banner: clsx('grid overflow-hidden rounded-card bg-espresso text-espresso-ink min-[900px]:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]'),
  bannerBody: clsx('m-0 max-w-[40ch] text-espresso-muted text-[16px] leading-[1.65]'),
  bannerCopy: clsx('p-8 flex flex-col items-start justify-center gap-y-4 min-[900px]:p-14'),
  bannerPicture: clsx('relative min-h-60 [background:var(--picture)] min-[900px]:min-h-[440px]'),
  bannerTitle: clsx(headingBase, 'max-w-[18ch] text-[32px] leading-[1.1] min-[900px]:text-[46px]'),
  button: clsx(buttonShape, focus, 'bg-accent text-accent-ink hover:bg-ink'),
  buttonCaramel: clsx(buttonShape, focusOnDark, 'bg-caramel text-caramel-ink hover:bg-bg'),
  buttonGhost: clsx(buttonShape, focusOnDark, 'border-2 border-espresso-ink text-espresso-ink hover:bg-espresso-ink hover:text-espresso'),
  cell: clsx('min-w-0'),
  cover: clsx('absolute inset-0 block w-full h-full object-cover'),
  eyebrow: clsx(eyebrowBase, 'text-accent'),
  eyebrowLight: clsx(eyebrowBase, 'text-caramel'),
  grid: clsx('p-0 m-0 grid list-none grid-cols-[repeat(2,minmax(0,1fr))] gap-x-4 gap-y-8 min-[900px]:grid-cols-[repeat(4,minmax(0,1fr))] min-[900px]:gap-x-6 min-[900px]:gap-y-10'),
  head: clsx('flex flex-wrap items-end justify-between gap-x-6 gap-y-3'),
  headCopy: clsx('flex flex-col gap-y-2'),
  headCentre: clsx('flex flex-col items-center gap-y-2 text-center'),
  heading: clsx(headingBase, 'text-[32px] leading-[1.1] min-[900px]:text-[46px]'),
  hero: clsx('bg-espresso text-espresso-ink'),
  heroAccent: clsx('text-caramel italic'),
  heroCopy: clsx('flex flex-col items-start justify-center gap-y-5 py-12 [order:2] min-[900px]:[order:0] min-[900px]:py-20'),
  heroInner: clsx(sectionBase, 'grid items-center gap-x-14 min-[900px]:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] min-[900px]:min-h-[600px]'),
  heroLead: clsx('m-0 max-w-[38ch] text-espresso-muted text-[17px] leading-[1.65]'),
  heroPicture: clsx('relative box-border mt-8 w-full aspect-[1/1] overflow-hidden rounded-full border-[10px] border-caramel [background:var(--picture)] min-[900px]:mt-0'),
  heroTitle: clsx(headingBase, 'max-w-[12ch] text-[52px] leading-[1] min-[900px]:text-[92px]'),
  menu: clsx('p-0 m-0 grid list-none gap-y-10 gap-x-8 min-[900px]:grid-cols-[repeat(3,minmax(0,1fr))]'),
  menuBody: clsx('m-0 max-w-[32ch] text-muted text-[15px] leading-[1.6]'),
  menuItem: clsx('min-w-0'),
  menuLink: clsx('group/menu flex flex-col items-center gap-y-3 text-center text-ink no-underline', focus),
  menuMore: clsx('mt-1 inline-flex items-center gap-x-2 text-accent text-[13px] font-bold tracking-[0.1em] uppercase underline-offset-[5px] group-hover/menu:underline'),
  menuPicture: clsx('relative w-[min(100%,240px)] aspect-[1/1] overflow-hidden rounded-full [background:var(--picture-alt)]'),
  menuTitle: clsx(headingBase, 'pt-2 text-[28px] leading-[1.1]'),
  more: clsx('inline-flex min-h-11 items-center gap-x-2 text-accent text-[14px] font-bold tracking-[0.08em] uppercase no-underline hover:underline underline-offset-[6px]', focus),
  promise: clsx('p-6 flex flex-col gap-y-1 border-t-[3px] border-t-accent bg-surface'),
  promiseBody: clsx('m-0 text-muted text-[15px]'),
  promiseTitle: clsx(headingBase, 'text-[22px] leading-[1.2]'),
  promises: clsx('p-0 m-0 grid list-none gap-4 min-[900px]:grid-cols-[repeat(3,minmax(0,1fr))] min-[900px]:gap-6'),
  rule: clsx('w-16 h-[3px] bg-caramel'),
  section: clsx(sectionBase, 'pt-16 flex flex-col gap-y-8 min-[900px]:pt-24 min-[900px]:gap-y-12'),
  signup: clsx('py-14 px-6 flex flex-col items-center gap-y-4 rounded-card bg-tint text-ink text-center min-[900px]:py-20'),
  signupBody: clsx('m-0 max-w-[50ch] text-ink-soft text-[16px] leading-[1.65]'),
  signupTitle: clsx(headingBase, 'text-[32px] leading-[1.1] min-[900px]:text-[46px]'),
  tile: clsx('min-w-0'),
  tileImage: clsx('absolute inset-0 block w-full h-full object-cover [transition:transform_700ms_ease] group-hover/tile:scale-[1.05] motion-reduce:[transition:none]'),
  tileLink: clsx('group/tile relative flex aspect-[3/4] items-end overflow-hidden rounded-card [background:var(--picture)] no-underline', focus),
  tileName: clsx('relative w-full py-4 px-4 bg-espresso text-espresso-ink font-heading text-[20px] leading-[1.2] wrap-anywhere min-[900px]:text-[24px]'),
  tiles: clsx('p-0 m-0 grid list-none grid-cols-[repeat(2,minmax(0,1fr))] gap-3 min-[900px]:grid-cols-[repeat(auto-fit,minmax(220px,1fr))] min-[900px]:gap-6'),
}
