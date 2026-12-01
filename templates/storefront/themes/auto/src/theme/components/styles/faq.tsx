import { clsx } from 'clsx'

const focus = 'focus-visible:[outline:2px_solid_var(--color-focus)] focus-visible:outline-offset-[2px]'

// The FAQ page's Tailwind classes (storefront ARCHITECTURE §3.4 "Classes").
export const faq = {
  page: clsx('pt-0 px-4 pb-12 flex box-border w-[min(100%,768px)] flex-col gap-y-10 gap-x-10 mx-auto min-[900px]:px-8 min-[900px]:pb-16'),
  groups: clsx('flex flex-col gap-y-10 gap-x-10'),
  groupTitle: clsx('mt-0 mx-0 mb-2 text-ink font-heading text-[22px] font-[var(--heading-weight)] min-[900px]:text-[26px]'),
  items: clsx('border-y border-y-line'),
  item: clsx('group [&+&]:border-t [&+&]:border-t-line'),
  question: clsx('py-3 px-0 flex min-h-13 items-center justify-between gap-y-4 gap-x-4 text-ink text-[16px] font-medium cursor-pointer list-none [&::marker]:text-[0]', focus),
  chevron: clsx('w-4.5 h-4.5 shrink-0 fill-none stroke-muted [stroke-linecap:round] [stroke-linejoin:round] stroke-2 transition-transform duration-200 ease-in-out group-open:rotate-180'),
  answer: clsx('pb-4 flex flex-col gap-y-3 gap-x-3 text-muted text-[16px] leading-[1.75]'),
  line: clsx('m-0 wrap-anywhere'),
  link: clsx('self-start text-ink font-semibold underline decoration-accent decoration-2 underline-offset-[3px]', focus),
  more: clsx('p-6 border border-line flex flex-col items-center gap-y-2 gap-x-2 rounded-card bg-soft text-center min-[900px]:p-8'),
  moreTitle: clsx('m-0 text-ink font-heading text-[22px] font-[var(--heading-weight)] min-[900px]:text-[26px]'),
  moreLead: clsx('m-0 text-muted'),
  contacts: clsx('mt-3 mx-0 mb-0 p-0 flex flex-wrap justify-center gap-y-3 gap-x-6 text-[14px] list-none wrap-anywhere'),
}
