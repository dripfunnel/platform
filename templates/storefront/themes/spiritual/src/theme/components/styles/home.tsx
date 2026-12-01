import { clsx } from 'clsx'

// The home styles' Tailwind classes, by the names the theme's markup uses (storefront ARCHITECTURE §3.4 "Classes").
const sectionBase = clsx('box-border w-[min(100%,1320px)] mx-auto px-4 min-[900px]:px-10')
const focus = clsx('focus-visible:[outline:2px_solid_var(--color-focus)] focus-visible:outline-offset-[3px]')
// On maroon the blue ring is too faint (WCAG 1.4.11), so those controls ring in saffron.
const focusOnDark = clsx('focus-visible:[outline:2px_solid_var(--color-saffron)] focus-visible:outline-offset-[3px]')
const buttonShape = clsx('py-0 px-7 inline-flex min-h-12 items-center justify-center gap-x-2 rounded-button text-[15px] font-semibold no-underline')
const eyebrowBase = clsx('m-0 text-[13px] font-semibold tracking-[0.18em] uppercase')
const headingBase = clsx('m-0 font-heading font-[var(--heading-weight)] tracking-[var(--heading-spacing)] [text-wrap:balance]')
// A temple arch: a tall rounded top in a saffron frame with a maroon inner line.
const arch = clsx('rounded-t-[999px] border-[8px] border-saffron [box-shadow:inset_0_0_0_3px_var(--color-maroon)]')

export const home = {
  actions: clsx('pt-2 flex flex-wrap items-center gap-3'),
  arrow: clsx('w-4 h-4 shrink-0 [fill:none] [stroke:currentcolor] [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2]'),
  banner: clsx('grid overflow-hidden rounded-card bg-maroon text-accent-ink min-[900px]:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]'),
  bannerBody: clsx('m-0 max-w-[40ch] text-footer-muted text-[16px] leading-[1.65]'),
  bannerCopy: clsx('p-8 flex flex-col items-start justify-center gap-y-4 min-[900px]:p-14 [&>p:first-child]:text-saffron'),
  bannerPicture: clsx('relative min-h-72 overflow-hidden [background:var(--picture)] min-[900px]:min-h-[480px]'),
  bannerTitle: clsx(headingBase, 'max-w-[18ch] text-[36px] leading-[1.1] min-[900px]:text-[52px]'),
  button: clsx(buttonShape, focus, 'bg-maroon text-accent-ink hover:bg-ink'),
  buttonCaramel: clsx(buttonShape, focus, 'bg-maroon text-accent-ink hover:bg-ink'),
  buttonGhost: clsx(buttonShape, focus, 'border-[1.5px] border-maroon text-maroon hover:bg-maroon hover:text-accent-ink'),
  cell: clsx('min-w-0'),
  cover: clsx('absolute inset-0 block w-full h-full object-cover'),
  eyebrow: clsx(eyebrowBase, 'text-maroon'),
  eyebrowLight: clsx(eyebrowBase, 'text-maroon'),
  grid: clsx('p-0 m-0 grid list-none grid-cols-[repeat(2,minmax(0,1fr))] gap-x-4 gap-y-8 min-[900px]:grid-cols-[repeat(4,minmax(0,1fr))] min-[900px]:gap-x-6 min-[900px]:gap-y-10'),
  head: clsx('flex flex-wrap items-end justify-between gap-x-6 gap-y-3'),
  headCentre: clsx('flex flex-col items-center gap-y-2 text-center'),
  headCopy: clsx('flex flex-col gap-y-2'),
  heading: clsx(headingBase, 'text-[36px] leading-[1.1] min-[900px]:text-[52px]'),
  hero: clsx('bg-tint pt-4'),
  heroAccent: clsx('block italic text-maroon'),
  heroCopy: clsx('flex flex-col items-start justify-center gap-y-5 py-12 [order:2] min-[900px]:[order:0] min-[900px]:py-20'),
  heroInner: clsx(sectionBase, 'grid items-end gap-x-16 pt-10 min-[900px]:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] min-[900px]:min-h-[600px]'),
  heroLead: clsx('m-0 max-w-[40ch] text-ink-soft text-[18px] leading-[1.65] wrap-anywhere'),
  heroPicture: clsx('relative box-border w-[min(100%,420px)] justify-self-center aspect-[3/4] overflow-hidden border-b-0 [background:var(--picture)]', arch),
  heroTitle: clsx(headingBase, 'max-w-[12ch] text-[52px] leading-[1] min-[900px]:text-[84px]'),
  menu: clsx('p-0 m-0 grid list-none gap-6 min-[900px]:grid-cols-[repeat(3,minmax(0,1fr))] min-[900px]:gap-8'),
  menuBody: clsx('m-0 max-w-[30ch] text-muted text-[15px] leading-[1.6]'),
  menuItem: clsx('min-w-0'),
  menuLink: clsx('group/menu flex h-full flex-col items-center gap-y-3 p-6 pb-8 rounded-card bg-surface text-center text-ink no-underline border border-line hover:border-saffron', focus),
  menuMore: clsx('mt-1 inline-flex items-center gap-x-2 text-maroon text-[15px] font-semibold underline-offset-[5px] group-hover/menu:underline'),
  menuPicture: clsx('relative box-border block w-[min(100%,220px)] aspect-[1/1] overflow-hidden rounded-full border-[6px] border-saffron [background:var(--picture-alt)]'),
  menuTitle: clsx(headingBase, 'pt-1 text-[30px] leading-[1.1]'),
  more: clsx('inline-flex min-h-11 items-center gap-x-2 text-maroon text-[15px] font-semibold no-underline hover:underline underline-offset-[6px]', focus),
  promise: clsx('p-6 flex flex-col gap-y-1 rounded-card bg-surface border-t-4 border-t-saffron'),
  promiseBody: clsx('m-0 text-muted text-[15px]'),
  promiseTitle: clsx(headingBase, 'text-[22px] leading-[1.2]'),
  promises: clsx('p-0 m-0 grid list-none gap-4 min-[900px]:grid-cols-[repeat(3,minmax(0,1fr))] min-[900px]:gap-6'),
  section: clsx(sectionBase, 'pt-16 flex flex-col gap-y-8 min-[900px]:pt-24 min-[900px]:gap-y-10'),
  signup: clsx('py-14 px-6 flex flex-col items-center gap-y-4 rounded-card bg-tint text-ink text-center min-[900px]:py-20'),
  signupBody: clsx('m-0 max-w-[50ch] text-ink-soft text-[16px] leading-[1.65]'),
  signupTitle: clsx(headingBase, 'text-[36px] leading-[1.1] min-[900px]:text-[52px]'),
  tile: clsx('min-w-0'),
  tileImage: clsx('absolute inset-0 block w-full h-full object-cover [transition:transform_600ms_ease] group-hover/tile:scale-[1.05] motion-reduce:[transition:none]'),
  tileLink: clsx('group/tile flex flex-col items-center gap-y-3 text-ink no-underline', focus),
  tileName: clsx('font-heading text-[22px] font-[var(--heading-weight)] leading-[1.2] text-center wrap-anywhere group-hover/tile:text-maroon min-[900px]:text-[26px]'),
  tilePicture: clsx('relative box-border block w-full aspect-[4/5] overflow-hidden [background:var(--picture)]', arch),
  tiles: clsx('p-0 m-0 grid list-none grid-cols-[repeat(2,minmax(0,1fr))] gap-x-4 gap-y-8 min-[900px]:grid-cols-[repeat(auto-fit,minmax(240px,1fr))] min-[900px]:gap-6'),
}
