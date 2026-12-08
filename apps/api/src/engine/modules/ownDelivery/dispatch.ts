import { pushPayloadSchema } from '#core/push'
import type postgres from 'postgres'
import { z } from 'zod'
import type { ActivityEntry, ActivityLog, RequestFacts } from '#auth/activity'
import type { SecretBox } from '#auth/secretBox'
import { DispatchRefused } from '#core/dispatch'
import { isUuid } from '#core/ids'
import { emitMeasurements, type Measurement } from '#core/metrics'
import type { PageWindow } from '#core/paging'
import type { TenantContext } from '#core/tenancy'
import { selectStoreEntitlement } from '#db/scoped/entitlements'
import { serialise, withScope, withSystemScope, type ScopedSql } from '#db/scoped/index'
import { insertOutbox, insertOutboxMany } from '#db/scoped/outbox'
import * as queries from '#db/scoped/dispatch'
import { carryNotice, lockDeliveryOrder, setFailed, setHandoverCode } from '#db/scoped/carry'
import { sealHandoverCode } from './handoverCode'

export const dispatchAudit = {
  created: 'delivery.created', ready: 'delivery.ready', offered: 'delivery.offered', accepted: 'delivery.accepted',
  assigned: 'delivery.assigned', cancelled: 'delivery.cancelled', declined: 'delivery.declined',
  unassigned: 'delivery.unassigned', handedBack: 'delivery.handed_back', online: 'rider.went_online', offline: 'rider.went_offline',
  recalled: 'delivery.recalled',
} as const
export const offerKind = 'delivery.offer'
export type Actor = Pick<ActivityEntry, 'actorKind' | 'actorId' | 'actorLabel'>
export interface DispatchFacts { storeId: string; partnerId: string; activity: ActivityLog; now: Date; actor?: Actor; facts?: RequestFacts; api?: ActivityEntry['api']; offeredRecorded?: boolean
  /** Where a transaction collects what it measured; its owner emits them once it has committed. */
  measured?: Measurement[] }
export const record = (tx: ScopedSql, f: DispatchFacts, action: string, id: string, reason: string | null = null) => f.activity.record(tx, {
  category: f.actor ? 'write' : 'system', action, result: 'success',
  ...(f.actor ?? { actorKind: 'job', actorId: null, actorLabel: null }), storeId: f.storeId, partnerId: f.partnerId,
  target: { type: action.startsWith('rider.') ? 'rider' : 'delivery', id, label: id }, reason,
  api: f.api ?? (f.actor?.actorKind === 'rider' ? 'delivery' : f.actor ? 'store' : 'system'), visibility: 'store',
  ...(f.facts ?? { requestId: null, ip: null, userAgent: null }),
})

export const push = (tx: ScopedSql, f: DispatchFacts, riderId: string, message: string, deliveryId: string, key: string) =>
  insertOutbox(tx, { kind: 'push', partnerId: f.partnerId, storeId: f.storeId, idempotencyKey: key,
    payload: pushPayloadSchema.parse({ subject: { kind: 'rider', id: riderId }, message, deliveryId }) })

const pushMany = (tx: ScopedSql, f: DispatchFacts, rows: { riderId: string; message: string; deliveryId: string; key: string }[]) => insertOutboxMany(tx, rows.map((r) => ({
  kind: 'push', partnerId: f.partnerId, storeId: f.storeId, idempotencyKey: r.key,
  payload: pushPayloadSchema.parse({ subject: { kind: 'rider', id: r.riderId }, message: r.message, deliveryId: r.deliveryId }),
})))

const close = async (tx: ScopedSql, f: DispatchFacts, d: queries.DeliveryRow, answer: 'taken' | 'expired') => {
  const offers = await queries.closeOffers(tx, d, answer, f.now)
  await pushMany(tx, f, offers.map((o) => ({ riderId: o.rider_id, message: 'rider.taken', deliveryId: d.id, key: `taken:${o.id}` })))
}
// The customer hears through the outbox, ids only (DELIVERY §6); a guest's order is its own subject. A test order tells nobody.
export const tellCustomer = async (tx: ScopedSql, f: DispatchFacts, d: queries.DeliveryRow, message: 'order.rider_assigned' | 'order.picked_up' | 'order.delivered' | 'order.not_delivered', key = `${message}:${d.id}`) => {
  const n = await carryNotice(tx, d)
  if (!n || n.test) return n
  await insertOutbox(tx, { kind: 'push', partnerId: f.partnerId, storeId: f.storeId, idempotencyKey: key,
    payload: pushPayloadSchema.parse({ subject: n.customer_id ? { kind: 'customer', id: n.customer_id } : { kind: 'order', id: n.order_id }, message, orderId: n.order_id }) })
  return n
}

export const queueRound = (tx: ScopedSql, f: DispatchFacts, d: queries.DeliveryRow) =>
  insertOutbox(tx, { kind: offerKind, partnerId: f.partnerId, storeId: f.storeId, idempotencyKey: `${d.id}:${d.offer_round}`, payload: { deliveryId: d.id, round: d.offer_round, ...(f.offeredRecorded ? { offeredRecorded: true } : {}) } })

export const createOwnDelivery = async (tx: ScopedSql, activity: ActivityLog, storeId: string, orderId: string, now: Date, origin?: Pick<ActivityEntry, 'actorKind' | 'actorId' | 'actorLabel' | 'api'>): Promise<void> => {
  const o = await queries.deliveryOrder(tx, storeId, orderId)
  if (!o || (o.payment_method !== 'cod' && o.payment_state !== 'paid')) return
  // Only the first: after a cancel, a new attempt is the merchant's Offer again (DELIVERY §3).
  if ((await queries.selectOrderDeliveries(tx, storeId, orderId)).length > 0) return
  const d = await queries.insertDelivery(tx, { storeId, orderId, warehouseId: o.delivery_warehouse_id, currency: o.currency,
    cash: o.payment_method === 'cod' ? o.cash : null, area: o.area, fee: o.fee, searching: o.dispatch_when === 'placed', now })
  if (!d) return
  const actor = origin ? { actorKind: origin.actorKind, actorId: origin.actorId, actorLabel: origin.actorLabel } : undefined
  const f = { storeId, partnerId: o.partner_id, activity, now, ...(origin && actor ? { actor, api: origin.api } : {}) }
  await record(tx, f, dispatchAudit.created, d.id)
  if (d.state === 'searching') await queueRound(tx, { storeId, partnerId: o.partner_id, activity, now }, d)
}

const unassign = async (tx: ScopedSql, f: DispatchFacts, d: queries.DeliveryRow, reason: string) => {
  await queries.setDeliveryState(tx, d, 'unassigned', f.now)
  f.measured?.push({ storeId: f.storeId, metric: 'dispatch_unassigned', value: 1 }, { storeId: f.storeId, metric: 'dispatch_offers_per_delivery', value: await queries.countOffers(tx, d) })
  await close(tx, f, d, 'expired')
  await record(tx, f, dispatchAudit.unassigned, d.id, reason)
  await insertOutbox(tx, { kind: 'email', partnerId: f.partnerId, storeId: f.storeId,
    idempotencyKey: `delivery-unassigned:${d.id}:${d.offer_round}`, payload: { template: 'delivery-unassigned', deliveryId: d.id } })
}

export const broadcastDelivery = async (sql: postgres.Sql, facts: DispatchFacts, deliveryId: string, round: number): Promise<void> => {
  const measured: Measurement[] = []
  await withSystemScope(sql, (tx) => broadcast(tx, { ...facts, measured }, deliveryId, round))
  emitMeasurements(measured)
}

const broadcast = async (tx: ScopedSql, f: DispatchFacts, deliveryId: string, round: number): Promise<void> => {
  const d = await queries.lockDelivery(tx, f.storeId, deliveryId)
  if (!d || d.state !== 'searching' || d.offer_round !== round) return
  const notice = await queries.dispatchNotice(tx, f.storeId, d.id)
  if (notice?.partner_id !== f.partnerId) return
  if (await queries.deliveryExpired(tx, d, f.now)) return unassign(tx, f, d, 'timeout')
  if (await queries.roundHasOffers(tx, d)) return
  const riders = await queries.candidates(tx, d, f.now)
  if (riders.length === 0) return unassign(tx, f, d, 'no_riders')
  await queries.insertOffers(tx, d, riders, f.now)
  await pushMany(tx, f, riders.map((r) => ({ riderId: r.rider_id, message: 'rider.offer', deliveryId: d.id, key: `offer:${d.id}:${round}:${r.rider_id}` })))
  if (!f.offeredRecorded) await record(tx, f, dispatchAudit.offered, d.id)
}

export const sweepDispatch = async (sql: postgres.Sql, activity: ActivityLog, now: Date): Promise<void> => {
  const measured: Measurement[] = []
  await withSystemScope(sql, (tx) => sweep(tx, activity, now, measured))
  emitMeasurements(measured)
}

const sweep = async (tx: ScopedSql, activity: ActivityLog, now: Date, measured: Measurement[]): Promise<void> => {
  for (const rider of await queries.expirePositions(tx, now)) {
    await record(tx, { storeId: rider.store_id, partnerId: rider.partner_id, activity, now }, dispatchAudit.offline, rider.id, 'stale')
  }
  for (const row of await queries.dueDeliveries(tx, now)) {
    const d = await queries.lockDelivery(tx, row.store_id, row.id)
    if (d?.state === 'searching') await unassign(tx, { storeId: row.store_id, partnerId: row.partner_id, activity, now, measured }, d, 'timeout')
  }
}

export const releaseRiderDeliveries = async (tx: ScopedSql, f: DispatchFacts, riderId: string, reason: string): Promise<void> => {
  await serialise(tx, `dispatch:${f.storeId}:${riderId}`)
  const rider = await queries.lockActiveRider(tx, f.storeId, riderId)
  const deliveries = await queries.riderDeliveries(tx, f.storeId, riderId)
  if (deliveries.some((d) => d.state === 'picked_up')) throw new DispatchRefused('RIDER_HAS_PARCEL')
  for (const d of deliveries) {
    await close(tx, f, d, 'expired')
    const next = await queries.startRound(tx, d, f.now, riderId)
    await setHandoverCode(tx, d, null)
    await record(tx, f, dispatchAudit.handedBack, d.id, reason)
    await queueRound(tx, f, next)
  }
  const offers = await queries.closeRiderOffers(tx, f.storeId, riderId, f.now)
  await pushMany(tx, f, offers.map((o) => ({ riderId, message: 'rider.taken', deliveryId: o.delivery_id, key: `taken:${o.id}` })))
  await queries.setOnline(tx, f.storeId, riderId, false, f.now)
  if (rider?.online_at) await record(tx, f, dispatchAudit.offline, riderId, reason)
}

export const cancelOrderDelivery = async (tx: ScopedSql, f: DispatchFacts, orderId: string): Promise<void> => {
  for (const row of await queries.selectOrderDeliveries(tx, f.storeId, orderId)) {
    const d = await queries.lockDelivery(tx, f.storeId, row.id)
    if (d && ['packing', 'searching', 'unassigned', 'assigned'].includes(d.state)) await cancel(tx, f, d)
  }
}
// The parcel comes back: the rider's view of the customer and the code end with the state (DELIVERY §3).
const recall = async (tx: ScopedSql, f: DispatchFacts, d: queries.DeliveryRow) => {
  const reason = d.code_unconfirmed_at ? 'unconfirmed' : 'recalled'
  await setFailed(tx, d, { at: f.now, reason, note: null, key: null })
  if (d.rider_id) await push(tx, f, d.rider_id, 'rider.recalled', d.id, `recalled:${d.id}`)
  await record(tx, f, dispatchAudit.recalled, d.id, reason)
}
// Every caller runs in system scope (the merchant's cancel, cancelOrder), so the code goes with the delivery.
const cancel = async (tx: ScopedSql, f: DispatchFacts, d: queries.DeliveryRow) => {
  await queries.setDeliveryState(tx, d, 'cancelled', f.now)
  await setHandoverCode(tx, d, null)
  await close(tx, f, d, 'expired')
  if (d.rider_id) await push(tx, f, d.rider_id, 'rider.cancelled', d.id, `cancelled:${d.id}`)
  await record(tx, f, dispatchAudit.cancelled, d.id)
}

const position = z.strictObject({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy: z.number().finite().nonnegative(), at: z.iso.datetime() })
export const createDispatch = (deps: { sql: postgres.Sql; context: TenantContext; activity: ActivityLog; facts: RequestFacts; now: () => Date; secrets?: SecretBox | null }) => {
  const { context, sql, activity, facts, now } = deps
  const secrets = deps.secrets ?? null
  const riderId = context.caller.kind === 'rider' ? context.caller.riderId : null
  const { caller } = context
  // A support session's person entries are rewritten to the session by its activity writer (auth/storeSupport).
  const actor: Actor = caller.kind === 'rider' ? { actorKind: 'rider', actorId: caller.riderId, actorLabel: null }
    : caller.kind === 'api-key' ? { actorKind: 'api_key', actorId: caller.keyId, actorLabel: null }
    : caller.kind === 'app' ? { actorKind: 'app_grant', actorId: caller.grantId, actorLabel: null }
    : { actorKind: 'person', actorId: caller.kind === 'person' || caller.kind === 'impersonation' ? caller.userId : null, actorLabel: null }
  const f = (): DispatchFacts => ({ storeId: context.storeId, partnerId: context.partnerId, activity, facts, now: now(), actor })
  const run = <T>(work: (tx: ScopedSql, facts: DispatchFacts) => Promise<T>, system = false) => {
    if (context.sellerScope.kind === 'seller' || (context.caller.kind === 'support' && context.caller.access === 'read')) throw new DispatchRefused('FORBIDDEN')
    // An accept answers the other riders' offers too, so a rider runs as the system; a person runs under its own scope (DATA-MODEL §3.6),
    // but as the system where it writes the handover code, which no request role may (migration 0364), or locks the order.
    const measured: Measurement[] = []
    const done = riderId || system ? withSystemScope(sql, (tx) => work(tx, { ...f(), measured })) : withScope(sql, context, (tx) => work(tx, { ...f(), measured }))
    return done.then((result) => {
      emitMeasurements(measured)
      return result
    })
  }
  const required = async (tx: ScopedSql, id: string) => {
    const d = isUuid(id) ? await queries.lockDelivery(tx, context.storeId, id) : null
    if (!d) throw new DispatchRefused('NOT_FOUND')
    return d
  }
  const merchant = () => { if (riderId) throw new DispatchRefused('FORBIDDEN') }
  return {
    online: (online: boolean) => run(async (tx, f) => {
      if (!riderId) throw new DispatchRefused('UNAUTHENTICATED')
      await serialise(tx, `dispatch:${context.storeId}:${riderId}`)
      const r = await queries.activeRider(tx, context.storeId, riderId)
      if (!r) throw new DispatchRefused('UNAUTHENTICATED')
      // A plan without own delivery still lets a rider carrying one go online to finish it (#1843).
      const inPlan = async () => (await selectStoreEntitlement(tx, context.storeId, 'own_delivery', f.now)).enabled === true || (await queries.riderDeliveries(tx, context.storeId, riderId)).length > 0
      if (online && (!(await queries.ownDeliveryEnabled(tx, context.storeId)) || !(await inPlan()))) throw new DispatchRefused('UNAVAILABLE')
      if (!online) await releaseRiderDeliveries(tx, f, riderId, 'offline')
      else await queries.setOnline(tx, context.storeId, riderId, true, f.now)
      if (online && !r.online_at) await record(tx, f, dispatchAudit.online, riderId)
      return true
    }),
    report: (raw: z.input<typeof position>) => run(async (tx, f) => {
      const p = position.safeParse(raw)
      if (!riderId || !p.success || new Date(p.data.at).getTime() > f.now.getTime() + 30_000) throw new DispatchRefused('INVALID_INPUT')
      await serialise(tx, `dispatch:${context.storeId}:${riderId}`)
      const r = await queries.activeRider(tx, context.storeId, riderId)
      if (!r?.online_at) throw new DispatchRefused('OFFLINE')
      const result = await queries.writePosition(tx, { ...p.data, at: new Date(p.data.at), now: f.now, storeId: context.storeId, riderId })
      if (result === 'limited') throw new DispatchRefused('RATE_LIMITED')
      return true
    }),
    offers: (window: PageWindow) => run((tx, f) => riderId ? queries.listOffers(tx, context.storeId, riderId, window, f.now) : Promise.reject(new DispatchRefused('UNAUTHENTICATED'))),
    answer: (id: string, accept: boolean) => run(async (tx, f) => {
      if (!riderId || !isUuid(id)) throw new DispatchRefused('TAKEN')
      await serialise(tx, `dispatch:${context.storeId}:${riderId}`)
      const offer = await queries.selectOffer(tx, context.storeId, riderId, id)
      if (!offer) throw new DispatchRefused('TAKEN')
      const d = await required(tx, offer.delivery_id)
      if (offer.answer || d.state !== 'searching' || offer.offer_round !== d.offer_round || await queries.deliveryExpired(tx, d, f.now)) throw new DispatchRefused('TAKEN')
      const r = await queries.activeRider(tx, context.storeId, riderId)
      if (!r?.online_at || !(await queries.freshPosition(tx, context.storeId, riderId, f.now))) throw new DispatchRefused('TAKEN')
      if (accept) {
        if ((await queries.riderDeliveries(tx, context.storeId, riderId)).length) throw new DispatchRefused('ON_DELIVERY')
        const sealed = await sealHandoverCode(secrets, d.id)
        if (!(await queries.assignRider(tx, d, riderId, f.now, false))) throw new DispatchRefused('TAKEN')
        await setHandoverCode(tx, d, sealed)
        await tellCustomer(tx, f, d, 'order.rider_assigned', `order.rider_assigned:${d.id}:${d.offer_round}`)
        if (d.searching_at) f.measured?.push({ storeId: f.storeId, metric: 'dispatch_accept_seconds', value: Math.max(0, Math.round((f.now.getTime() - d.searching_at.getTime()) / 1000)) })
        f.measured?.push({ storeId: f.storeId, metric: 'dispatch_offers_per_delivery', value: await queries.countOffers(tx, d) })
      }
      await queries.answerOffer(tx, context.storeId, riderId, offer.id, accept ? 'accepted' : 'declined', f.now)
      if (accept) await close(tx, f, d, 'taken')
      await record(tx, f, accept ? dispatchAudit.accepted : dispatchAudit.declined, d.id)
      return true
    }),
    ready: (orderId: string) => run(async (tx, f) => {
      merchant()
      if (!isUuid(orderId)) throw new DispatchRefused('NOT_FOUND')
      const rows = await queries.selectOrderDeliveries(tx, context.storeId, orderId)
      const d = await required(tx, rows[0]?.id ?? '')
      if (d.state !== 'packing') throw new DispatchRefused('NOT_PACKING')
      const next = await queries.startRound(tx, d, f.now)
      await record(tx, f, dispatchAudit.ready, d.id)
      await queueRound(tx, f, next)
      return true
    }),
    assign: (id: string, to: string) => run(async (tx, f) => {
      merchant()
      if (!isUuid(to)) throw new DispatchRefused('NOT_FOUND')
      await serialise(tx, `dispatch:${context.storeId}:${to}`)
      const d = await required(tx, id)
      if (!await queries.activeRider(tx, context.storeId, to)) throw new DispatchRefused('NOT_FOUND')
      const sealed = await sealHandoverCode(secrets, d.id)
      if (!await queries.assignRider(tx, d, to, f.now, true)) throw new DispatchRefused('NOT_UNASSIGNED')
      await setHandoverCode(tx, d, sealed)
      await close(tx, f, d, 'taken')
      await push(tx, f, to, 'rider.assigned', d.id, `assigned:${d.id}:${d.offer_round}`)
      await tellCustomer(tx, f, d, 'order.rider_assigned', `order.rider_assigned:${d.id}:${d.offer_round}`)
      await record(tx, f, dispatchAudit.assigned, d.id)
      return true
    }, true),
    again: (id: string) => run(async (tx, f) => {
      merchant()
      // The order first, as cancelOrder takes it: a cancel then sees the new delivery, or this sees the cancelled order.
      if (isUuid(id)) await lockDeliveryOrder(tx, context.storeId, id)
      const d = await required(tx, id)
      if (!['unassigned', 'cancelled', 'failed'].includes(d.state)) throw new DispatchRefused('NOT_UNASSIGNED')
      let next: queries.DeliveryRow
      if (d.state !== 'unassigned') {
        const order = await queries.deliveryOrder(tx, context.storeId, d.order_id, false)
        if (!order) throw new DispatchRefused('NOT_FOUND')
        const created = await queries.insertDelivery(tx, { storeId: context.storeId, orderId: d.order_id, warehouseId: d.warehouse_id, currency: d.currency, cash: d.cash_due_amount, area: order.area, fee: order.fee, searching: true, now: f.now })
        if (!created) throw new DispatchRefused('NOT_UNASSIGNED')
        next = created
        await record(tx, f, dispatchAudit.created, next.id)
      } else {
        await close(tx, f, d, 'expired')
        next = await queries.startRound(tx, d, f.now)
      }
      await record(tx, f, dispatchAudit.offered, next.id)
      await queueRound(tx, { ...f, offeredRecorded: true }, next)
      return true
    }, true),
    cancel: (id: string) => run(async (tx, f) => {
      merchant()
      const d = await required(tx, id)
      if (d.state === 'picked_up') await recall(tx, f, d)
      else if (['packing', 'searching', 'unassigned', 'assigned'].includes(d.state)) await cancel(tx, f, d)
      else throw new DispatchRefused('NOT_CANCELLABLE')
      return true
    }, true),
  }
}
