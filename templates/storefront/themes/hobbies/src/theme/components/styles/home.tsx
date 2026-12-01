import { clsx } from 'clsx'

// The home styles' Tailwind classes, by the names the theme's markup uses (storefront ARCHITECTURE §3.4 "Classes").
const sectionBase = clsx('box-border w-[min(100%,1320px)] mx-auto px-4 min-[900px]:px-10')
const focus = clsx('focus-visible:[outline:2px_solid_var(--color-focus)] focus-visible:outline-offset-[3px]')
// On the cabinet's teal the blue ring is too faint (WCAG 1.4.11), so those controls ring in brass.
const focusOnDark = clsx('focus-visible:[outline:2px_solid_var(--color-brass)] focus-visible:outline-offset-[3px]')
const buttonShape = clsx('py-0 px-7 inline-flex min-h-12 items-center justify-center gap-x-2 rounded-button text-[13px] font-bold tracking-[0.16em] uppercase no-underline')
const eyebrowBase = clsx('m-0 text-[12px] font-bold tracking-[0.22em] uppercase')
const headingBase = clsx('m-0 font-heading font-[var(--heading-weight)] tracking-[var(--heading-spacing)] [text-wrap:balance]')
// A display frame: a brass moulding round a cream mat.
const framed = clsx('border-[10px] border-brass [box-shadow:inset_0_0_0_10px_var(--color-mat),0_18px_40px_var(--color-shade-50)]')
// A small brass museum label.
const label = clsx('py-1.5 px-4 border border-brass bg-mat text-ink font-heading text-[16px] italic leading-[1.2]')

export const home = {
  actions: clsx('pt-2 flex flex-wrap items-center gap-3'),
  arrow: clsx('w-4 h-4 shrink-0 [fill:none] [stroke:currentcolor] [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2]'),
  banner: clsx('grid overflow-hidden rounded-card bg-accent text-accent-ink border-t-[5px] border-double border-t-brass min-[900px]:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]'),
  bannerBody: clsx('m-0 max-w-[40ch] text-footer-muted text-[16px] leading-[1.65]'),
  bannerCopy: clsx('p-8 flex flex-col items-start justify-center gap-y-4 min-[900px]:p-14 [&>p:first-child]:text-brass'),
  bannerPicture: clsx('relative min-h-64 overflow-hidden [background:var(--picture)] min-[900px]:min-h-[440px]'),
  bannerTitle: clsx(headingBase, 'max-w-[18ch] text-[34px] leading-[1.1] min-[900px]:text-[48px]'),
  button: clsx(buttonShape, focus, 'bg-accent text-accent-ink hover:bg-ink'),
  buttonCaramel: clsx(buttonShape, focusOnDark, 'bg-brass text-ink hover:bg-mat'),
  buttonGhost: clsx(buttonShape, focusOnDark, 'border border-brass text-header-ink hover:bg-brass hover:text-ink'),
  cell: clsx('min-w-0'),
  cover: clsx('absolute inset-0 block w-full h-full object-cover'),
  eyebrow: clsx(eyebrowBase, 'text-accent'),
  eyebrowLight: clsx(eyebrowBase, 'text-brass'),
  grid: clsx('p-0 m-0 grid list-none grid-cols-[repeat(2,minmax(0,1fr))] gap-x-4 gap-y-8 min-[900px]:grid-cols-[repeat(4,minmax(0,1fr))] min-[900px]:gap-x-6 min-[900px]:gap-y-10'),
  head: clsx('flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-b-line pb-4'),
  headCentre: clsx('flex flex-col items-center gap-y-2 text-center'),
  headCopy: clsx('flex flex-col gap-y-2'),
  heading: clsx(headingBase, 'text-[34px] leading-[1.1] min-[900px]:text-[48px]'),
  hero: clsx('bg-header-bg text-header-ink'),
  heroAccent: clsx('italic text-brass'),
  heroCopy: clsx('flex flex-col items-start justify-center gap-y-5 py-12 [order:2] min-[900px]:[order:0] min-[900px]:py-20'),
  heroInner: clsx(sectionBase, 'grid items-center gap-x-16 pt-10 min-[900px]:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] min-[900px]:min-h-[600px] min-[900px]:pt-0'),
  heroLead: clsx('m-0 max-w-[40ch] text-footer-muted text-[18px] leading-[1.65] wrap-anywhere'),
  heroPicture: clsx('relative box-border aspect-[4/5] w-[min(100%,440px)] justify-self-center overflow-hidden [background:var(--picture)]', framed),
  heroTitle: clsx(headingBase, 'max-w-[13ch] text-[50px] leading-[1] min-[900px]:text-[80px]'),
  menu: clsx('p-0 m-0 grid list-none gap-6 min-[900px]:grid-cols-[repeat(3,minmax(0,1fr))] min-[900px]:gap-8'),
  menuBody: clsx('m-0 max-w-[32ch] text-muted text-[15px] leading-[1.6]'),
  menuItem: clsx('min-w-0'),
  menuLink: clsx('group/menu flex h-full flex-col items-center gap-y-3 p-5 pb-7 rounded-card bg-surface text-center text-ink no-underline border border-line hover:border-brass', focus),
  menuMore: clsx('mt-1 inline-flex items-center gap-x-2 text-accent text-[13px] font-bold tracking-[0.14em] uppercase underline-offset-[5px] group-hover/menu:underline'),
  menuPicture: clsx('relative block w-full aspect-[4/3] overflow-hidden [background:var(--picture-alt)] border-[6px] border-brass'),
  menuTitle: clsx(label, 'not-italic -mt-6 relative text-[22px]'),
  more: clsx('inline-flex min-h-11 items-center gap-x-2 text-accent text-[13px] font-bold tracking-[0.14em] uppercase no-underline hover:underline underline-offset-[6px]', focus),
  promise: clsx('p-6 flex flex-col gap-y-1 rounded-card bg-surface border border-line [box-shadow:inset_0_0_0_4px_var(--color-surface),inset_0_0_0_5px_var(--color-line)]'),
  promiseBody: clsx('m-0 text-muted text-[15px]'),
  promiseTitle: clsx(headingBase, 'text-[21px] leading-[1.2]'),
  promises: clsx('p-0 m-0 grid list-none gap-4 min-[900px]:grid-cols-[repeat(3,minmax(0,1fr))] min-[900px]:gap-6'),
  section: clsx(sectionBase, 'pt-16 flex flex-col gap-y-8 min-[900px]:pt-24 min-[900px]:gap-y-10'),
  signup: clsx('py-14 px-6 flex flex-col items-center gap-y-4 rounded-card bg-soft text-ink text-center border border-brass [box-shadow:inset_0_0_0_6px_var(--color-soft),inset_0_0_0_7px_var(--color-brass)] min-[900px]:py-20'),
  signupBody: clsx('m-0 max-w-[50ch] text-ink-soft text-[16px] leading-[1.65]'),
  signupTitle: clsx(headingBase, 'text-[34px] leading-[1.1] min-[900px]:text-[48px]'),
  tile: clsx('min-w-0'),
  tileImage: clsx('absolute inset-0 block w-full h-full object-cover [transition:transform_600ms_ease] group-hover/tile:scale-[1.04] motion-reduce:[transition:none]'),
  tileLink: clsx('group/tile flex flex-col items-center text-ink no-underline', focus),
  tileName: clsx(label, 'relative -mt-5 z-1 text-[19px] text-center wrap-anywhere min-[900px]:text-[22px]'),
  tilePicture: clsx('relative block w-full aspect-[4/5] overflow-hidden [background:var(--picture)] border-[8px] border-surface [box-shadow:0_0_0_1px_var(--color-line),0_14px_30px_var(--color-shade-50)]'),
  tiles: clsx('p-0 m-0 grid list-none grid-cols-[repeat(2,minmax(0,1fr))] gap-x-4 gap-y-10 min-[900px]:grid-cols-[repeat(auto-fit,minmax(240px,1fr))] min-[900px]:gap-x-8'),
}
