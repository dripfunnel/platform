import type { ApiMoney } from '../../api/orders'
import type { StoreHome } from '../../api/home'
import type { StorefrontStatus, StorefrontTemplate } from '../../api/storefront'
import { fill, formatCount, locale, messages, plural } from '../../messages'
import { moneyText } from '../orders/orderView'

// How PortalHome words the API's `home` (FIRST-RELEASE §5): "Needs you", the checklist and the numbers. Every count and
// sum is the API's, and a figure a seat may not see arrives as null and is left out here.

const words = messages.home

export type TaskKind = 'toShip' | 'collect' | 'approval' | 'lowStock' | 'courier'

export interface Task {
  kind: TaskKind
  count: number
  title: string
  body: string
  /** The order a payment to collect opens. */
  orderId?: string | null
}

const dayText = (iso: string, timeZone: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone }).format(new Date(iso))

/** "Needs you" in the prototype's order: shipping, payments, approval, stock, then couriers. */
export const tasksOf = (home: StoreHome): Task[] => {
  const tasks: Task[] = []
  const t = words.tasks
  if (home.toShip > 0)
    tasks.push({
      kind: 'toShip',
      count: home.toShip,
      title: plural(t.toShip.title, home.toShip),
      body: home.oldestToShipAt ? fill(t.toShip.body, { partly: formatCount(home.partlyShipped), date: dayText(home.oldestToShipAt, home.timeZone) }) : '',
    })
  const collect = home.paymentsToCollect
  if (collect && collect.count > 0) tasks.push({ kind: 'collect', count: collect.count, title: plural(t.collect.title, collect.count), body: t.collect.body, orderId: collect.firstOrderId })
  if (home.awaitingApproval) tasks.push({ kind: 'approval', count: home.awaitingApproval, title: plural(t.approval.title, home.awaitingApproval), body: t.approval.body })
  const low = home.lowStock
  if (low && low.count > 0) {
    // "a, b, c", as the prototype lists them.
    const names = new Intl.ListFormat(locale, { type: 'unit', style: 'short' }).format(low.names)
    tasks.push({ kind: 'lowStock', count: low.count, title: plural(t.lowStock.title, low.count), body: low.count > low.names.length ? fill(t.lowStock.more, { names }) : names })
  }
  const couriers = home.rejectedCouriers ?? []
  if (couriers[0]) tasks.push({ kind: 'courier', count: couriers.length, title: fill(t.courier.title, { name: couriers[0] }), body: t.courier.body })
  return tasks
}

export type SetupKey = 'category' | 'products' | 'collections' | 'brand' | 'storefront' | 'live'

/** Where the store's first site is: waiting on the category and brand, ready to create, being made, failed, made, being published, published, or not read. */
export type StorefrontPhase = 'locked' | 'ready' | 'creating' | 'failed' | 'open' | 'publishing' | 'done' | 'unavailable'

/** What the storefront step reads (`storefront` and `storefrontTemplates`); the Owner's, who may publish. */
export interface StorefrontSetup {
  status: StorefrontStatus
  published: boolean
  template: StorefrontTemplate | null
  previewReady: boolean
  /** The publish under way, followed until it ends. */
  publishing: string | null
  /** Where shoppers reach the live site, for "View your live site". */
  host: string | null
}

export interface SetupItem {
  key: SetupKey
  done: boolean
  note: string | null
}

export const storefrontPhaseOf = (site: StorefrontSetup, prepared: boolean): StorefrontPhase => {
  if (site.published) return 'done'
  if (site.publishing) return 'publishing'
  if (site.status === 'creating') return 'creating'
  if (site.status === 'not_started' || site.status === 'create_failed') return !prepared ? 'locked' : site.status === 'create_failed' ? 'failed' : 'ready'
  return 'open'
}

/** The site is made (or live): the preview step is done and Make it live can start. */
export const siteMade = (phase: StorefrontPhase): boolean => phase === 'open' || phase === 'publishing' || phase === 'done'

/** The logo step is done with a logo and a favicon, or a logo and the favicon put off for later. */
export const brandDone = (setup: NonNullable<StoreHome['setup']>): boolean => setup.brand === true || setup.brandSkipped === true

/**
 * The checklist, only the items the API gave this seat. The country, currency and language are set at sign-up, so they
 * aren't a step; the site is two: see the preview, then make it live.
 */
export const setupOf = (home: StoreHome, categoryName: string | null = null, site: StorefrontSetup | 'unavailable' | null = null, phase: StorefrontPhase | null = null): SetupItem[] => {
  if (!home.setup || home.hasOrders) return []
  const setup = home.setup
  const items: SetupItem[] = []
  // What the shop sells, the Owner's (DATA-MODEL §7.2): before products, as the sections it suggests shape them.
  if (setup.category !== null) items.push({ key: 'category', done: setup.category, note: setup.category ? categoryName : null })
  // No payments or shipping step: new stores start with Cash on delivery and a flat rate (#1406).
  for (const key of ['products', 'collections'] as const) {
    const done = setup[key]
    if (done !== null) items.push({ key, done, note: null })
  }
  if (setup.brand !== null) items.push({ key: 'brand', done: brandDone(setup), note: null })
  if (site) {
    const made = site !== 'unavailable' && phase !== null && siteMade(phase)
    items.push({ key: 'storefront', done: made, note: null }, { key: 'live', done: site !== 'unavailable' && site.published, note: null })
  }
  return items
}

/** "X of Y". */
export const setupCount = (items: SetupItem[]): { done: number; total: number } => ({ done: items.filter((i) => i.done).length, total: items.length })

export interface Delta {
  text: string
  tone: 'up' | 'down' | 'muted'
}

/** Each figure with its own change (one a currency), then the card's note. */
export interface NumberCard {
  key: 'sales' | 'orders' | 'average' | 'returning'
  label: string
  figures: { value: string; delta: Delta | null }[]
  note: string | null
}

const pctChange = (now: ApiMoney, before: ApiMoney): number | null => {
  const b = Number(before.amount)
  return b === 0 ? null : Math.round(((Number(now.amount) - b) / b) * 100)
}

/** The numbers row: money only when the API sent it (`reports.read`, ACCESS §5.1), one figure a currency. */
export const numbersOf = (home: StoreHome): NumberCard[] => {
  const n = words.numbers
  const cards: NumberCard[] = []
  const sales = home.sales
  const nothing = [{ value: n.none, delta: null }]
  if (sales) {
    const figures = sales.map((s) => {
      const pct = pctChange(s.yesterday, s.dayBefore)
      const delta: Delta = pct === null ? { text: n.nothingBefore, tone: 'muted' } : { text: fill(pct >= 0 ? n.up : n.down, { pct: formatCount(Math.abs(pct)) }), tone: pct >= 0 ? 'up' : 'down' }
      return { value: moneyText(s.yesterday), delta }
    })
    cards.push({ key: 'sales', label: n.salesYesterday, figures: figures.length > 0 ? figures : nothing, note: null })
  }
  cards.push({ key: 'orders', label: n.ordersToday, figures: [{ value: formatCount(home.ordersToday), delta: null }], note: fill(n.ordersYesterday, { count: formatCount(home.ordersYesterday) }) })
  if (sales) {
    const averages = sales.flatMap((s) => (s.averageWeek ? [{ value: moneyText(s.averageWeek), delta: null }] : []))
    cards.push({ key: 'average', label: n.average, figures: averages.length > 0 ? averages : nothing, note: n.averageNote })
  }
  if (home.returningCustomers !== null) cards.push({ key: 'returning', label: n.returning, figures: [{ value: formatCount(home.returningCustomers), delta: null }], note: n.returningNote })
  return cards
}

/** "Good morning" by the hour in the store's own zone. */
export const greetingOf = (name: string, timeZone: string, now: Date): string => {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(now))
  return fill(hour < 12 ? words.greeting.morning : hour < 18 ? words.greeting.afternoon : words.greeting.evening, { name })
}

export const dateLineOf = (store: string, timeZone: string, now: Date): string =>
  fill(words.dateLine, { date: new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(now), store })
