import { clsx } from 'clsx'

// The home styles' Tailwind classes, by the names the theme's markup uses (storefront ARCHITECTURE §3.4 "Classes").
const sectionBase = clsx('box-border w-[min(100%,1320px)] mx-auto px-4 min-[900px]:px-10')
const focus = clsx('focus-visible:[outline:2px_solid_var(--color-focus)] focus-visible:outline-offset-[3px]')
// On the noir bands the blue ring is too faint (WCAG 1.4.11), so those controls ring in paper.
const focusOnDark = clsx('focus-visible:[outline:2px_solid_var(--color-noir-ink)] focus-visible:outline-offset-[3px]')
const buttonShape = clsx('py-0 px-7 inline-flex min-h-12 items-center justify-center rounded-button font-mono text-[12px] tracking-[0.16em] uppercase no-underline')
const labelBase = clsx('m-0 font-mono text-[12px] tracking-[0.18em] uppercase')
const headingBase = clsx('m-0 font-heading font-[var(--heading-weight)] tracking-[var(--heading-spacing)] [text-wrap:balance]')

export const home = {
  actions: clsx('pt-3 flex flex-wrap items-center justify-center gap-3'),
  arrow: clsx('w-4 h-4 shrink-0 [fill:none] [stroke:currentcolor] [stroke-linecap:square] [stroke-width:1.5]'),
  buttonDark: clsx(buttonShape, focus, 'mt-2 bg-ink text-bg hover:bg-accent'),
  buttonGhost: clsx(buttonShape, focusOnDark, 'border border-noir-ink text-noir-ink hover:bg-noir-ink hover:text-noir'),
  buttonLight: clsx(buttonShape, focusOnDark, 'bg-noir-ink text-noir hover:bg-surface'),
  cell: clsx('min-w-0'),
  cover: clsx('absolute inset-0 block w-full h-full object-cover'),
  grid: clsx('p-0 m-0 grid list-none grid-cols-[repeat(2,minmax(0,1fr))] gap-x-4 gap-y-10 min-[900px]:grid-cols-[repeat(4,minmax(0,1fr))] min-[900px]:gap-x-6 min-[900px]:gap-y-12'),
  head: clsx('flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-ink pb-4'),
  headCopy: clsx('flex flex-col gap-y-2'),
  heading: clsx(headingBase, 'text-[34px] leading-[1.1] min-[900px]:text-[46px]'),
  hero: clsx('relative bg-noir text-noir-ink'),
  heroAccent: clsx('italic'),
  heroCopy: clsx('absolute inset-0 z-1 box-border px-4 flex flex-col items-center justify-center gap-y-4 text-center'),
  heroLabel: clsx(labelBase, 'text-noir-muted'),
  heroLead: clsx('m-0 max-w-[42ch] text-noir-ink text-[16px] leading-[1.65]'),
  heroPicture: clsx('relative w-full h-[72vh] min-h-[480px] max-h-[620px] overflow-hidden [background:var(--picture)] min-[900px]:h-[min(84vh,760px)] min-[900px]:max-h-none'),
  heroShade: clsx('absolute inset-0 bg-[linear-gradient(0deg,var(--color-shade-85),var(--color-shade-55))]'),
  heroTitle: clsx(headingBase, 'max-w-[16ch] text-[48px] leading-[1.02] min-[900px]:text-[84px]'),
  index: clsx('p-0 m-0 list-none'),
  indexItem: clsx('border-b border-line'),
  indexLink: clsx('group/idx flex min-h-20 items-center gap-x-4 py-3 text-ink no-underline min-[900px]:gap-x-8 min-[900px]:min-h-24', focus),
  indexName: clsx('flex-1 font-heading text-[26px] leading-[1.15] wrap-anywhere group-hover/idx:italic group-hover/idx:text-accent min-[900px]:text-[40px]'),
  indexNumber: clsx('w-8 font-mono text-[12px] text-muted'),
  indexPicture: clsx('relative hidden w-16 h-16 shrink-0 overflow-hidden [background:var(--picture-alt)] min-[900px]:block min-[900px]:w-20 min-[900px]:h-20'),
  label: clsx(labelBase, 'text-accent'),
  more: clsx('inline-flex min-h-11 items-center gap-x-2 text-ink font-mono text-[12px] tracking-[0.14em] uppercase underline underline-offset-[6px] hover:text-accent', focus),
  noir: clsx('mt-20 bg-noir text-noir-ink min-[900px]:mt-28'),
  noirBody: clsx('m-0 max-w-[42ch] text-noir-muted text-[16px] leading-[1.75]'),
  noirCopy: clsx('flex flex-col items-start gap-y-5'),
  noirInner: clsx(sectionBase, 'py-16 grid items-center gap-y-10 gap-x-16 min-[900px]:py-24 min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]'),
  noirPicture: clsx('relative w-full aspect-[3/2] overflow-hidden [background:var(--picture)]'),
  noirTitle: clsx(headingBase, 'text-[36px] leading-[1.08] min-[900px]:text-[52px]'),
  note: clsx('min-w-0 flex flex-col gap-y-2'),
  noteBody: clsx('m-0 max-w-[34ch] text-muted text-[15px] leading-[1.6]'),
  noteImage: clsx('absolute inset-0 block w-full h-full object-contain'),
  noteLabel: clsx(labelBase, 'pt-3 text-muted'),
  notePicture: clsx('relative w-full aspect-[3/4] overflow-hidden border border-line bg-surface'),
  noteTitle: clsx(headingBase, 'text-[28px] italic leading-[1.15]'),
  notes: clsx('p-0 m-0 grid list-none gap-y-10 gap-x-8 min-[900px]:grid-cols-[repeat(3,minmax(0,1fr))]'),
  promise: clsx('py-5 flex flex-col gap-y-1.5 border-t border-ink'),
  promiseBody: clsx('m-0 text-muted text-[15px]'),
  promiseTitle: clsx(labelBase, 'text-ink'),
  promises: clsx('p-0 m-0 grid list-none gap-x-8 min-[900px]:grid-cols-[repeat(3,minmax(0,1fr))]'),
  section: clsx(sectionBase, 'pt-16 flex flex-col gap-y-8 min-[900px]:pt-24 min-[900px]:gap-y-10'),
  signup: clsx('py-14 px-6 flex flex-col items-center gap-y-3 border border-ink text-center min-[900px]:py-20'),
  signupBody: clsx('m-0 max-w-[46ch] text-muted text-[16px] leading-[1.7]'),
  signupTitle: clsx(headingBase, 'text-[34px] leading-[1.1] min-[900px]:text-[46px]'),
}
