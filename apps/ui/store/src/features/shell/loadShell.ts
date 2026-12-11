import { ApiError } from '@dripfunnel/shared/graphql'
import { redirect } from '@tanstack/react-router'
import { actingStore, rememberActing } from '../../acting'
import { isApiError } from '../../api/client'
import { shellSample } from '../../api/sample'
import { holdsSupportSession } from '../../api/supportSession'
import { partnerConsoleUrl } from '../../partnerConsole'
import { badgesOf, readShell, seatOf, storesFrom, type Acting, type Me, type StoreChoice, type StoreState } from '../../api/shell'
import type { NavBadgeSource, Seat } from '../../nav'
import { identifyOnce } from '../../tracking/tracking'

export interface ShellSearch {
  as?: string | undefined
  store?: string | undefined
  state?: string | undefined
}

export interface ShellData {
  me: Me
  acting: Acting
  seat: Seat
  stores: StoreChoice[]
  state: StoreState | null
  badges: Record<NavBadgeSource, number>
  /** The caller is a partner's support session (ACCESS §8.3), not one of the store's people. */
  inSupport: boolean
}

const shellFields: readonly string[] = ['me', 'myStores', 'storeState', 'navBadges']

/** The acting store is suspended (SAAS §4.2): the shell says so and whom to contact, never the load error. */
export class StoreSuspended extends Error {
  constructor(readonly store: string, readonly otherStores: boolean, readonly inSupport: boolean) {
    super('The store is suspended.')
  }
}

/**
 * The signed-in person in their acting store, before any screen loads (ACCESS.md §4). Nobody signed
 * in goes to sign-in and comes back; no acting store, or one no longer held, goes to the chooser.
 */
export const loadShell = async (search: ShellSearch, here: string): Promise<ShellData> => {
  const sample = shellSample(search)
  const sampleSeat = sample?.me.acting ? seatOf(sample.me.acting) : null
  if (sample?.me.acting && sampleSeat) return { me: sample.me, acting: sample.me.acting, seat: sampleSeat, stores: sample.stores, state: sample.state, badges: sample.badges, inSupport: false }
  const { data, errors } = await readShell()
  // A refusal tied to none of the shell's fields (no path) is the whole answer failing: the error screen.
  const stray = errors.find((e) => !shellFields.includes(String(e.path[0])))
  if (stray) throw stray.error
  const refused = (field: string) => errors.find((e) => e.path[0] === field)?.error
  const meRefused = refused('me')
  if (meRefused) throw meRefused
  const me = data.me
  if (!me) {
    // An agent whose session ended or ran out goes back to the partner console, not the store's sign-in.
    if (await holdsSupportSession().catch(() => false)) throw redirect({ href: partnerConsoleUrl, reloadDocument: true })
    throw redirect({ to: '/sign-in', search: { next: here } })
  }
  const seat = me.acting ? seatOf(me.acting) : null
  if (!me.acting || !seat) {
    // The remembered store is no longer theirs (removed, suspended): the chooser asks again.
    if (actingStore()) rememberActing(null)
    throw redirect({ to: '/stores', search: { next: here } })
  }
  const forget = () => {
    rememberActing(null)
    return redirect({ to: '/stores', search: { next: here } })
  }
  // The store's reads refused FORBIDDEN: it is no longer held. A refused badge count only draws no badge.
  // A support session holds no store list of its own (ACCESS §8.3, #1112): its one store is the acting one.
  const storesRefused = refused('myStores')
  const support = isApiError(storesRefused, 'BLOCKED_FOR_SUPPORT')
  const failed = [refused('storeState'), support ? undefined : storesRefused].filter((e): e is ApiError => e !== undefined)
  if (failed.some((e) => isApiError(e, 'FORBIDDEN'))) throw forget()
  if (isApiError(refused('storeState'), 'STORE_SUSPENDED')) {
    const others = data.myStores ? data.myStores.nodes.length > 1 || data.myStores.pageInfo.hasNextPage : false
    throw new StoreSuspended(me.acting.store.name, others, support)
  }
  if (failed[0]) throw failed[0]
  if (support) return { me, acting: me.acting, seat, stores: [], state: data.storeState, badges: badgesOf(data.navBadges), inSupport: true }
  if (!data.myStores) throw new ApiError('EMPTY_RESPONSE', 'The API returned no stores.')
  try {
    const stores = await storesFrom(data.myStores)
    identifyOnce(me.id, me.email, me.acting.plan?.name)
    return { me, acting: me.acting, seat, stores, state: data.storeState, badges: badgesOf(data.navBadges), inSupport: false }
  } catch (error) {
    if (isApiError(error, 'FORBIDDEN')) throw forget()
    throw error
  }
}
