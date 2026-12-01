import { clsx } from 'clsx'

// The home styles' Tailwind classes, by the names the theme's markup uses (storefront ARCHITECTURE §3.4 "Classes").
const sectionBase = clsx('box-border w-[min(100%,1320px)] mx-auto px-4 min-[900px]:px-10')
const focus = clsx('focus-visible:[outline:2px_solid_var(--color-focus)] focus-visible:outline-offset-[3px]')
// Over photos and on tomato the blue ring is too faint (WCAG 1.4.11), so those controls ring in cream.
const focusOnDark = clsx('focus-visible:[outline:2px_solid_var(--color-bg)] focus-visible:outline-offset-[3px]')
const buttonShape = clsx('py-0 px-6 inline-flex min-h-12 items-center justify-center gap-x-2 rounded-button text-[15px] font-semibold no-underline')
const eyebrowBase = clsx('m-0 text-[13px] font-semibold tracking-[0.1em] uppercase')
const headingBase = clsx('m-0 font-heading font-[var(--heading-weight)] tracking-[var(--heading-spacing)] [text-wrap:balance]')
const shade = clsx('bg-[linear-gradient(90deg,var(--color-shade-80),var(--color-shade-40)_55%,var(--color-shade-0))]')

export const home = {
  actions: clsx('pt-2 flex flex-wrap items-center gap-x-4 gap-y-3'),
  arrow: clsx('w-4 h-4 shrink-0 [fill:none] [stroke:currentcolor] [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2]'),
  banner: clsx('relative overflow-hidden min-h-80 rounded-card [background:var(--picture)] min-[900px]:min-h-[440px]'),
  bannerBody: clsx('m-0 max-w-[38ch] text-[16px] leading-[1.6]'),
  bannerCopy: clsx('absolute inset-0 p-7 flex flex-col items-start justify-center gap-y-4 text-on-photo min-[900px]:p-14'),
  bannerShade: clsx('absolute inset-0', shade),
  bannerTitle: clsx(headingBase, 'max-w-[16ch] text-[34px] leading-[1.08] min-[900px]:text-[50px]'),
  button: clsx(buttonShape, focus, 'bg-accent text-accent-ink hover:bg-ink'),
  buttonGhost: clsx(buttonShape, focusOnDark, 'border-2 border-on-photo text-on-photo hover:bg-on-photo hover:text-ink'),
  buttonMustard: clsx(buttonShape, focusOnDark, 'bg-mustard text-mustard-ink hover:bg-on-photo'),
  card: clsx('min-w-0'),
  cardImage: clsx('absolute inset-0 block w-full h-full object-cover [transition:transform_600ms_ease] group-hover/card2:scale-[1.04] motion-reduce:[transition:none]'),
  cardLabel: clsx('px-4 pt-1 text-accent text-[12px] font-semibold tracking-[0.1em] uppercase'),
  cardLink: clsx('group/card2 flex h-full flex-col gap-y-1 rounded-card border-2 border-dashed border-line bg-surface p-2.5 pb-5 text-ink no-underline hover:border-accent', focus),
  cardName: clsx('px-4 font-heading text-[22px] leading-[1.15] wrap-anywhere group-hover/card2:text-accent'),
  cardPicture: clsx('relative mb-2 block w-full aspect-[3/2] overflow-hidden rounded-[10px] [background:var(--picture-alt)]'),
  cards: clsx('p-0 m-0 grid list-none grid-cols-[repeat(2,minmax(0,1fr))] gap-3 min-[900px]:grid-cols-[repeat(auto-fit,minmax(240px,1fr))] min-[900px]:gap-6'),
  cell: clsx('min-w-0'),
  cover: clsx('absolute inset-0 block w-full h-full object-cover'),
  duo: clsx('p-0 m-0 grid list-none gap-4 min-[900px]:grid-cols-[repeat(2,minmax(0,1fr))] min-[900px]:gap-6'),
  duoCopy: clsx('flex flex-col items-start gap-y-1.5 p-6 min-[900px]:p-8'),
  duoItem: clsx('min-w-0'),
  duoLabel: clsx('py-1 px-3 rounded-full bg-mustard text-mustard-ink text-[12px] font-semibold tracking-[0.08em] uppercase'),
  duoLink: clsx('group/duo grid h-full overflow-hidden rounded-card bg-tint text-ink no-underline grid-cols-[minmax(0,1fr)_minmax(0,1fr)] hover:bg-soft', focus),
  duoMore: clsx('mt-2 inline-flex items-center gap-x-2 text-accent text-[15px] font-semibold underline-offset-[5px] group-hover/duo:underline'),
  duoPicture: clsx('relative block min-h-44 [background:var(--picture-alt)] min-[900px]:min-h-60'),
  duoTitle: clsx(headingBase, 'text-[26px] leading-[1.1] min-[900px]:text-[32px]'),
  eyebrow: clsx(eyebrowBase, 'text-accent'),
  grid: clsx('p-0 m-0 grid list-none grid-cols-[repeat(2,minmax(0,1fr))] gap-x-4 gap-y-8 min-[900px]:grid-cols-[repeat(4,minmax(0,1fr))] min-[900px]:gap-x-6 min-[900px]:gap-y-10'),
  head: clsx('flex flex-wrap items-end justify-between gap-x-6 gap-y-3'),
  headCopy: clsx('flex flex-col gap-y-2'),
  heading: clsx(headingBase, 'text-[32px] leading-[1.1] min-[900px]:text-[44px]'),
  hero: clsx('relative bg-ink'),
  heroAccent: clsx('text-mustard italic'),
  heroCopy: clsx('absolute inset-0 z-1 box-border w-[min(100%,1320px)] mx-auto px-4 flex flex-col items-start justify-center gap-y-4 text-on-photo min-[900px]:px-10'),
  heroEyebrow: clsx(eyebrowBase, 'text-mustard'),
  heroLead: clsx('m-0 max-w-[40ch] text-[16px] leading-[1.65] min-[900px]:text-[18px]'),
  heroPicture: clsx('relative w-full h-[64vh] min-h-[460px] max-h-[600px] overflow-hidden [background:var(--picture)] min-[900px]:h-[min(78vh,720px)] min-[900px]:max-h-none'),
  heroShade: clsx('absolute inset-0', shade),
  heroTitle: clsx(headingBase, 'max-w-[14ch] text-[48px] leading-[1.02] min-[900px]:text-[80px]'),
  more: clsx('inline-flex min-h-11 items-center gap-x-2 text-accent text-[15px] font-semibold no-underline hover:underline underline-offset-[6px]', focus),
  promise: clsx('p-6 flex flex-col gap-y-1 rounded-card border-2 border-dashed border-line'),
  promiseBody: clsx('m-0 text-muted text-[15px]'),
  promiseTitle: clsx(headingBase, 'text-[22px] leading-[1.2]'),
  promises: clsx('p-0 m-0 grid list-none gap-4 min-[900px]:grid-cols-[repeat(3,minmax(0,1fr))] min-[900px]:gap-6'),
  section: clsx(sectionBase, 'pt-14 flex flex-col gap-y-8 min-[900px]:pt-20 min-[900px]:gap-y-10'),
  signup: clsx('py-14 px-6 flex flex-col items-center gap-y-4 rounded-card bg-accent text-accent-ink text-center min-[900px]:py-20'),
  signupBody: clsx('m-0 max-w-[50ch] text-[16px] leading-[1.65]'),
  signupTitle: clsx(headingBase, 'text-[32px] leading-[1.1] min-[900px]:text-[46px]'),
  story: clsx(sectionBase, 'pt-16 grid items-center gap-y-8 gap-x-14 min-[900px]:pt-24 min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]'),
  storyBody: clsx('m-0 max-w-[42ch] text-ink-soft text-[17px] leading-[1.7]'),
  storyCopy: clsx('flex flex-col items-start gap-y-5'),
  storyPicture: clsx('relative w-full aspect-[3/2] overflow-hidden rounded-card [background:var(--picture)]'),
}
