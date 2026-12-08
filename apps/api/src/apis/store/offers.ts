import { GraphQLError } from 'graphql'
import { pageOf } from '#core/paging'
import { catalogExportKind } from '#engine/modules/catalog/index'
import { createOfferCodesExport, createOffersService, offerCodesExportAudit, offersAudit, type Action, type CodeBatchRow, type CodeCheck, type OfferCodesExportDto, type OfferResults, type Condition, type OfferInput, type OfferKind, type OffersRefusal, type OffersResult, type OfferStatusFilter, type OfferView } from '#engine/modules/promotions/index'
import { allowanceFor, planLimitFor } from '#saas/entitlements/index'
import { queueSideEffect } from '#saas/outbox/index'
import { forbidden } from '../graphql/scope'
import { actingCaller, type StoreContext } from './access'
import { moneyInputType, moneyType, pageInfoType, type Money, type StoreBuilder } from './builder'
import { storePage } from './refusals'

// Offers (FIRST-RELEASE §8, §19; Offers and OfferEditor): the merchant side's alone. Owner and Manager write, Staff read
// (ACCESS §5.1); no supplier role holds an offers permission and the `store` scope refuses every supplier.

const words: Record<OffersRefusal, string> = {
  INVALID_INPUT: 'Something here isn’t valid.',
  NOT_FOUND: 'That offer isn’t here.',
  READ_ONLY: 'A read-only support session can’t change this store.',
  STALE_REVISION: 'Someone changed this offer since you opened it.',
  CODE_TAKEN: 'Another offer already uses that code.',
  UNKNOWN_TARGET: 'Something this offer names isn’t in your store any more.',
  CURRENCY_NOT_SOLD: 'Give amounts only in the currencies your store sells in.',
  PLAN_LIMIT: 'Your plan doesn’t include this.',
  NOT_A_CODE_OFFER: 'Single-use codes are for an offer shoppers get with a code.',
  TOO_MANY: 'That’s more codes than one offer can hold.',
  CODES_EXHAUSTED: 'We couldn’t make that many new codes with this prefix. Try longer codes or another prefix.',
}

const statuses: readonly OfferStatusFilter[] = ['live', 'scheduled', 'off', 'ended']
const kinds: readonly OfferKind[] = ['products', 'order', 'bxgy', 'shipping']
const triggers = ['automatic', 'code'] as const

const moneyOf = (amounts: Readonly<Record<string, bigint>> | null | undefined): Money[] =>
  Object.entries(amounts ?? {}).map(([currency, amount]) => ({ currency, amount: amount.toString() }))

interface TargetsShape {
  productIds: string[]
  collectionIds: string[]
  filterValueIds: string[]
}
type ConditionShape = Partial<Record<string, unknown>> & { operation: string }

interface MoneyIn {
  currency: string
  amount: string
}
interface TargetsIn {
  productIds?: (string | number)[] | null | undefined
  collectionIds?: (string | number)[] | null | undefined
  filterValueIds?: (string | number)[] | null | undefined
}
interface ConditionIn {
  operation: string
  amounts?: MoneyIn[] | null | undefined
  minimum?: number | null | undefined
  productIds?: (string | number)[] | null | undefined
  collectionIds?: (string | number)[] | null | undefined
  filterValueIds?: (string | number)[] | null | undefined
  groupIds?: (string | number)[] | null | undefined
  customerIds?: (string | number)[] | null | undefined
  countries?: string[] | null | undefined
  days?: number[] | null | undefined
  from?: string | null | undefined
  to?: string | null | undefined
  conditions?: ConditionIn[] | null | undefined
}

/** A list of amounts as the engine takes them, one per currency; a currency given twice is refused, never collapsed. */
const amountsIn = (list: MoneyIn[] | null | undefined): Record<string, string> | undefined => {
  if (!list) return undefined
  const out: Record<string, string> = {}
  for (const m of list) {
    if (m.currency in out) throw new GraphQLError(words.INVALID_INPUT, { extensions: { code: 'INVALID_INPUT' } })
    out[m.currency] = m.amount
  }
  return out
}
/** The flat GraphQL input as the engine's schema reads it: only the fields given, ids as strings. */
const compact = (o: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined))
const idsIn = (list: (string | number)[] | null | undefined) => list?.map(String)
const targetsIn = (t: TargetsIn | null | undefined) => (t ? compact({ productIds: idsIn(t.productIds), collectionIds: idsIn(t.collectionIds), filterValueIds: idsIn(t.filterValueIds) }) : t)
const conditionIn = (c: ConditionIn): Record<string, unknown> =>
  compact({
    ...c,
    amounts: amountsIn(c.amounts),
    productIds: idsIn(c.productIds),
    collectionIds: idsIn(c.collectionIds),
    filterValueIds: idsIn(c.filterValueIds),
    groupIds: idsIn(c.groupIds),
    customerIds: idsIn(c.customerIds),
    conditions: c.conditions?.map(conditionIn),
  })

export const registerOffers = (builder: StoreBuilder) => {
  const PageInfo = pageInfoType(builder)
  const MoneyType = moneyType(builder)
  const MoneyInput = moneyInputType(builder)

  const service = (ctx: StoreContext) => {
    if (!ctx.sql) throw forbidden()
    const sql = ctx.sql
    const caller = actingCaller(ctx)
    return createOffersService({
      sql,
      context: caller.context,
      actor: { id: caller.person.id, partnerId: caller.person.partnerId },
      activity: ctx.activity,
      facts: ctx.facts,
      plan: {
        allows: async (key) => (await planLimitFor(sql, caller.context, { key }, ctx.now())) === null,
        liveAllowance: () => allowanceFor(sql, caller.context, 'live_offers', ctx.now()),
      },
      now: ctx.now,
    })
  }

  const exportsOf = (ctx: StoreContext) => {
    if (!ctx.sql) throw forbidden()
    const caller = actingCaller(ctx)
    return createOfferCodesExport({
      sql: ctx.sql,
      context: caller.context,
      actor: { id: caller.person.id, label: caller.person.name || caller.person.email, partnerId: caller.person.partnerId },
      activity: ctx.activity,
      facts: ctx.facts,
      now: ctx.now,
      queue: (tx, payload) => queueSideEffect(tx, { kind: catalogExportKind, idempotencyKey: payload.jobId, payload, partnerId: payload.partnerId, storeId: payload.storeId }),
    })
  }

  const answered = async <T>(ctx: StoreContext, result: OffersResult<T>): Promise<T> => {
    if (result.ok) return result.value
    if (result.reason === 'PLAN_LIMIT' && ctx.sql) {
      const check = result.key === 'live_offers' ? { key: result.key, total: result.wanted ?? 0 } : { key: result.key }
      const limit = await planLimitFor(ctx.sql, actingCaller(ctx).context, check, ctx.now())
      throw new GraphQLError(words.PLAN_LIMIT, { extensions: { code: 'PLAN_LIMIT', key: result.key, limit: limit?.limit ?? null, unlockedBy: limit?.unlockedBy ?? null } })
    }
    const facts = result.reason === 'STALE_REVISION' ? { revision: result.revision } : result.reason === 'CODE_TAKEN' ? { offerId: result.holder.offerId, name: result.holder.name, status: result.holder.status } : {}
    throw new GraphQLError(words[result.reason], { extensions: { code: result.reason, ...facts } })
  }

  const Targets = builder.objectRef<TargetsShape>('OfferTargets').implement({
    fields: (t) => ({ productIds: t.idList({ resolve: (x) => x.productIds }), collectionIds: t.idList({ resolve: (x) => x.collectionIds }), filterValueIds: t.idList({ resolve: (x) => x.filterValueIds }) }),
  })
  const Exclusions = builder.objectRef<{ giftCards: boolean; onSale: boolean }>('OfferExclusions').implement({
    fields: (t) => ({ giftCards: t.exposeBoolean('giftCards'), onSale: t.exposeBoolean('onSale') }),
  })
  const BuyGet = builder.objectRef<{ quantity: number; targets: TargetsShape | null }>('OfferBuyGet').implement({
    fields: (t) => ({ quantity: t.exposeInt('quantity'), targets: t.field({ type: Targets, nullable: true, resolve: (x) => x.targets }) }),
  })
  type Tier = Extract<Action, { operation: 'tiered_discount' }>['tiers'][number]
  const StepName = builder.objectRef<{ language: string; name: string }>('OfferStepName').implement({
    fields: (t) => ({ language: t.exposeString('language'), name: t.exposeString('name') }),
  })
  const TierType = builder.objectRef<Tier>('OfferTier').implement({
    fields: (t) => ({
      minimum: t.field({ type: [MoneyType], resolve: (x) => moneyOf(x.minimum) }),
      percent: t.int({ nullable: true, resolve: (x) => x.percent ?? null }),
      amounts: t.field({ type: [MoneyType], resolve: (x) => moneyOf(x.amounts) }),
      // What shoppers see for this step; null on a step saved before steps had names (#1948).
      name: t.string({ nullable: true, resolve: (x) => x.name ?? null }),
      names: t.field({ type: [StepName], resolve: (x) => Object.entries(x.names ?? {}).map(([language, name]) => ({ language, name })) }),
    }),
  })
  const field = <K extends string>(c: ConditionShape | Action, key: K): unknown => (c as Record<string, unknown>)[key]
  const ConditionType = builder.objectRef<Condition>('OfferCondition')
  ConditionType.implement({
    // The engine's operation keys (OFFERS-DESIGN §3.1), each with the arguments it takes; the others are empty.
    fields: (t) => ({
      operation: t.string({ resolve: (c) => c.operation }),
      amounts: t.field({ type: [MoneyType], resolve: (c) => moneyOf(field(c, 'amounts') as Record<string, bigint> | undefined) }),
      minimum: t.int({ nullable: true, resolve: (c) => (field(c, 'minimum') as number | undefined) ?? null }),
      productIds: t.idList({ resolve: (c) => (field(c, 'productIds') as string[] | undefined) ?? [] }),
      collectionIds: t.idList({ resolve: (c) => (field(c, 'collectionIds') as string[] | undefined) ?? [] }),
      filterValueIds: t.idList({ resolve: (c) => (field(c, 'filterValueIds') as string[] | undefined) ?? [] }),
      groupIds: t.idList({ resolve: (c) => (field(c, 'groupIds') as string[] | undefined) ?? [] }),
      customerIds: t.idList({ resolve: (c) => (field(c, 'customerIds') as string[] | undefined) ?? [] }),
      countries: t.stringList({ resolve: (c) => (field(c, 'countries') as string[] | undefined) ?? [] }),
      days: t.intList({ resolve: (c) => (field(c, 'days') as number[] | undefined) ?? [] }),
      from: t.string({ nullable: true, resolve: (c) => (field(c, 'from') as string | undefined) ?? null }),
      to: t.string({ nullable: true, resolve: (c) => (field(c, 'to') as string | undefined) ?? null }),
      conditions: t.field({ type: [ConditionType], resolve: (c) => (c.operation === 'any_of' ? c.conditions : []) }),
    }),
  })
  const ActionType = builder.objectRef<Action>('OfferAction').implement({
    fields: (t) => ({
      operation: t.string({ resolve: (a) => a.operation }),
      percent: t.int({ nullable: true, resolve: (a) => (field(a, 'percent') as number | undefined) ?? null }),
      amounts: t.field({ type: [MoneyType], resolve: (a) => moneyOf(field(a, 'amounts') as Record<string, bigint> | undefined) }),
      cap: t.field({ type: [MoneyType], resolve: (a) => moneyOf(field(a, 'cap') as Record<string, bigint> | null | undefined) }),
      targets: t.field({ type: Targets, nullable: true, resolve: (a) => (field(a, 'targets') as TargetsShape | undefined) ?? null }),
      exclude: t.field({ type: Exclusions, nullable: true, resolve: (a) => (field(a, 'exclude') as { giftCards: boolean; onSale: boolean } | undefined) ?? null }),
      buy: t.field({ type: BuyGet, nullable: true, resolve: (a) => (a.operation === 'buy_x_get_y' ? a.buy : null) }),
      get: t.field({ type: BuyGet, nullable: true, resolve: (a) => (a.operation === 'buy_x_get_y' ? a.get : null) }),
      oncePerOrder: t.boolean({ resolve: (a) => a.operation === 'buy_x_get_y' && a.oncePerOrder }),
      // percent or fixed, for a tiered offer
      kind: t.string({ nullable: true, resolve: (a) => (a.operation === 'tiered_discount' ? a.kind : null) }),
      tiers: t.field({ type: [TierType], resolve: (a) => (a.operation === 'tiered_discount' ? a.tiers : []) }),
    }),
  })
  const Combines = builder.objectRef<{ product: boolean; order: boolean; shipping: boolean }>('OfferCombines').implement({
    fields: (t) => ({ product: t.exposeBoolean('product'), order: t.exposeBoolean('order'), shipping: t.exposeBoolean('shipping') }),
  })
  const at = (d: Date | null) => (d ? new Date(d).toISOString() : null)
  const Offer = builder.objectRef<OfferView>('Offer').implement({
    fields: (t) => ({
      id: t.exposeID('id'),
      // Shown to shoppers on the cart, receipt and invoice (OFFERS fact 13).
      name: t.exposeString('name'),
      internalName: t.exposeString('internal_name', { nullable: true }),
      description: t.exposeString('description', { nullable: true }),
      // automatic or code
      trigger: t.exposeString('trigger'),
      code: t.exposeString('code', { nullable: true }),
      // live, scheduled, off, ended or used_up; "ending soon" is the portal's reading of endsAt
      status: t.exposeString('status'),
      enabled: t.exposeBoolean('enabled'),
      // Paused by a smaller plan (SAAS §6.2): "Paused — over your plan", under Off until it ends.
      pausedByPlan: t.exposeBoolean('paused_by_plan'),
      startsAt: t.string({ nullable: true, resolve: (o) => at(o.starts_at) }),
      endsAt: t.string({ nullable: true, resolve: (o) => at(o.ends_at) }),
      totalUsesLimit: t.exposeInt('total_uses_limit', { nullable: true }),
      perCustomerLimit: t.exposeInt('per_customer_limit', { nullable: true }),
      usesCount: t.exposeInt('uses_count'),
      combines: t.field({ type: Combines, resolve: (o) => o.combines_with }),
      // "Include customisation extras" (OFFERS-DESIGN §3.1): off reads a customised line at its version's price alone.
      includeCustomisation: t.exposeBoolean('include_customisation'),
      conditions: t.field({ type: [ConditionType], resolve: (o) => o.conditions }),
      action: t.field({ type: ActionType, resolve: (o) => o.action }),
      revision: t.exposeInt('revision'),
      createdAt: t.string({ resolve: (o) => new Date(o.created_at).toISOString() }),
      updatedAt: t.string({ resolve: (o) => new Date(o.updated_at).toISOString() }),
    }),
  })
  const OfferPage = builder.objectRef<{ nodes: OfferView[]; pageInfo: { startCursor: string | null; endCursor: string | null; hasPreviousPage: boolean; hasNextPage: boolean } }>('OfferPage').implement({
    fields: (t) => ({ nodes: t.field({ type: [Offer], resolve: (p) => p.nodes }), pageInfo: t.field({ type: PageInfo, resolve: (p) => p.pageInfo }) }),
  })
  const Counts = builder.objectRef<Record<OfferStatusFilter, number>>('OfferCounts').implement({
    fields: (t) => ({ live: t.exposeInt('live'), scheduled: t.exposeInt('scheduled'), off: t.exposeInt('off'), ended: t.exposeInt('ended') }),
  })
  const Batch = builder.objectRef<CodeBatchRow>('OfferCodeBatch').implement({
    fields: (t) => ({
      id: t.exposeID('id'),
      prefix: t.exposeString('prefix'),
      length: t.exposeInt('length'),
      count: t.exposeInt('count'),
      used: t.exposeInt('used'),
      createdAt: t.string({ resolve: (b) => new Date(b.created_at).toISOString() }),
    }),
  })
  const BatchPage = builder.objectRef<{ nodes: CodeBatchRow[]; pageInfo: { startCursor: string | null; endCursor: string | null; hasPreviousPage: boolean; hasNextPage: boolean } }>('OfferCodeBatchPage').implement({
    fields: (t) => ({ nodes: t.field({ type: [Batch], resolve: (p) => p.nodes }), pageInfo: t.field({ type: PageInfo, resolve: (p) => p.pageInfo }) }),
  })
  const Check = builder.objectRef<CodeCheck>('OfferCodeCheck').implement({
    fields: (t) => ({
      code: t.exposeString('code'),
      // Null once the offer is deleted.
      offer: t.field({ type: Offer, nullable: true, resolve: (c) => c.offer }),
      deleted: t.exposeBoolean('deleted'),
      singleUse: t.exposeBoolean('singleUse'),
      usedAt: t.string({ nullable: true, resolve: (c) => at(c.usedAt) }),
      expiresAt: t.string({ nullable: true, resolve: (c) => at(c.expiresAt) }),
      // WORKS, INVALID, EXPIRED or USED_UP: what a shopper typing it meets (O3).
      answer: t.exposeString('answer'),
    }),
  })
  const money = (list: { amount: bigint; currency: string }[]): Money[] => list.map((m) => ({ amount: m.amount.toString(), currency: m.currency }))
  const Day = builder.objectRef<{ day: string; uses: number }>('OfferDay').implement({ fields: (t) => ({ day: t.exposeString('day'), uses: t.exposeInt('uses') }) })
  const Results = builder.objectRef<OfferResults>('OfferResults').implement({
    fields: (t) => ({
      // Each a placed order; a cancellation before fulfilment gives its use back.
      uses: t.exposeInt('uses'),
      discountGiven: t.field({ type: [MoneyType], resolve: (r) => money(r.given) }),
      salesWithOffer: t.field({ type: [MoneyType], resolve: (r) => money(r.sales) }),
      averageOrder: t.field({ type: [MoneyType], resolve: (r) => money(r.averageOrder) }),
      // The last 30 days that had a use, by day in the store's time zone.
      byDay: t.field({ type: [Day], resolve: (r) => r.byDay }),
    }),
  })
  const CodesExport = builder.objectRef<OfferCodesExportDto>('OfferCodesExport').implement({
    fields: (t) => ({
      id: t.exposeID('id'),
      // queued, done, failed or expired
      state: t.exposeString('state'),
      rows: t.exposeInt('rows', { nullable: true }),
      csv: t.exposeString('csv', { nullable: true }),
      requestedAt: t.string({ resolve: (e) => e.requestedAt.toISOString() }),
      expiresAt: t.string({ nullable: true, resolve: (e) => at(e.expiresAt) }),
    }),
  })
  const Saved = builder.objectRef<{ id: string; revision: number }>('SavedOffer').implement({ fields: (t) => ({ id: t.exposeID('id'), revision: t.exposeInt('revision') }) })

  const TargetsInput = builder.inputType('OfferTargetsInput', { fields: (t) => ({ productIds: t.idList(), collectionIds: t.idList(), filterValueIds: t.idList() }) })
  const ExclusionsInput = builder.inputType('OfferExclusionsInput', { fields: (t) => ({ giftCards: t.boolean(), onSale: t.boolean() }) })
  const BuyGetInput = builder.inputType('OfferBuyGetInput', { fields: (t) => ({ quantity: t.int({ required: true }), targets: t.field({ type: TargetsInput }) }) })
  const StepNameInput = builder.inputType('OfferStepNameInput', { fields: (t) => ({ language: t.string({ required: true }), name: t.string({ required: true }) }) })
  const TierInput = builder.inputType('OfferTierInput', {
    fields: (t) => ({ minimum: t.field({ type: [MoneyInput], required: true }), percent: t.int(), amounts: t.field({ type: [MoneyInput] }), name: t.string(), names: t.field({ type: [StepNameInput] }) }),
  })
  const ConditionInput = builder.inputRef<ConditionIn>('OfferConditionInput')
  ConditionInput.implement({
    fields: (t) => ({
      operation: t.string({ required: true }),
      amounts: t.field({ type: [MoneyInput] }),
      minimum: t.int(),
      productIds: t.idList(),
      collectionIds: t.idList(),
      filterValueIds: t.idList(),
      groupIds: t.idList(),
      customerIds: t.idList(),
      countries: t.stringList(),
      days: t.intList(),
      from: t.string(),
      to: t.string(),
      conditions: t.field({ type: [ConditionInput] }),
    }),
  })
  const ActionInput = builder.inputType('OfferActionInput', {
    fields: (t) => ({
      operation: t.string({ required: true }),
      percent: t.int(),
      amounts: t.field({ type: [MoneyInput] }),
      cap: t.field({ type: [MoneyInput] }),
      targets: t.field({ type: TargetsInput }),
      exclude: t.field({ type: ExclusionsInput }),
      buy: t.field({ type: BuyGetInput }),
      get: t.field({ type: BuyGetInput }),
      oncePerOrder: t.boolean(),
      kind: t.string(),
      tiers: t.field({ type: [TierInput] }),
    }),
  })
  const CombinesInput = builder.inputType('OfferCombinesInput', { fields: (t) => ({ product: t.boolean({ required: true }), order: t.boolean({ required: true }), shipping: t.boolean({ required: true }) }) })
  const OfferInputType = builder.inputType('OfferInput', {
    fields: (t) => ({
      name: t.string({ required: true }),
      internalName: t.string(),
      description: t.string(),
      trigger: t.string({ required: true }),
      code: t.string(),
      // On and no start date is live at once: the editor's Start now; on with a start is Schedule; off is Keep off (#337).
      enabled: t.boolean({ required: true }),
      startsAt: t.string(),
      endsAt: t.string(),
      totalUsesLimit: t.int(),
      perCustomerLimit: t.int(),
      combines: t.field({ type: CombinesInput, required: true }),
      // Left out is on for a new offer and unchanged on an edit.
      includeCustomisation: t.boolean(),
      conditions: t.field({ type: [ConditionInput], required: true }),
      action: t.field({ type: ActionInput, required: true }),
    }),
  })

  const instant = (value: string | null | undefined): Date | null => {
    if (value === null || value === undefined || value === '') return null
    const d = new Date(value)
    if (Number.isNaN(d.getTime()) || !/[zZ]|[+-]\d\d:\d\d$/.test(value)) throw new GraphQLError(words.INVALID_INPUT, { extensions: { code: 'INVALID_INPUT' } })
    return d
  }

  const read = { api: 'store', scope: 'store', permission: 'offers.read', target: 'none' } as const
  const write = (audit: string) => ({ api: 'store', scope: 'store', permission: 'offers.write', target: 'none', audit }) as const

  builder.queryFields((t) => ({
    offers: t.field({
      type: OfferPage,
      args: { status: t.arg.string(), kind: t.arg.string(), trigger: t.arg.string(), search: t.arg.string(), first: t.arg.int(), after: t.arg.string(), before: t.arg.string() },
      extensions: { access: read },
      resolve: async (_, args, ctx) => {
        const status = args.status ? (statuses.find((s) => s === args.status) ?? false) : null
        const kind = args.kind ? (kinds.find((k) => k === args.kind) ?? false) : null
        const trigger = args.trigger ? (triggers.find((k) => k === args.trigger) ?? false) : null
        if (status === false || kind === false || trigger === false) throw new GraphQLError(words.INVALID_INPUT, { extensions: { code: 'INVALID_INPUT' } })
        const window = storePage(args)
        return pageOf(await service(ctx).list({ status, kind, trigger, search: args.search ?? null }, window), window, (o) => ({ occurredAt: new Date(o.created_at), id: o.id }))
      },
    }),
    // The tabs' counts (B1): Used up counts as Ended.
    offerCounts: t.field({ type: Counts, extensions: { access: read }, resolve: (_, __, ctx) => service(ctx).tabCounts() }),
    offer: t.field({ type: Offer, nullable: true, args: { id: t.arg.id({ required: true }) }, extensions: { access: read }, resolve: (_, args, ctx) => service(ctx).detail(String(args.id)) }),
    offerCodeBatches: t.field({
      type: BatchPage,
      args: { offerId: t.arg.id({ required: true }), first: t.arg.int(), after: t.arg.string(), before: t.arg.string() },
      extensions: { access: read },
      resolve: async (_, args, ctx) => {
        const window = storePage(args)
        return pageOf(await service(ctx).batches(String(args.offerId), window), window, (b) => ({ occurredAt: new Date(b.created_at), id: b.id }))
      },
    }),
    // "Check a code a customer gives you": one answer, null, for a code that's malformed and one the store doesn't hold.
    checkCode: t.field({
      type: Check,
      nullable: true,
      args: { code: t.arg.string({ required: true }) },
      extensions: { access: read },
      resolve: async (_, args, ctx) => {
        const caller = actingCaller(ctx)
        const allowed = ctx.allowCodeCheck ? await ctx.allowCodeCheck(`offer-code:${caller.context.storeId}:${caller.person.id}`) : false
        if (!allowed) throw new GraphQLError('Too many checks. Wait a minute and try again.', { extensions: { code: 'RATE_LIMITED' } })
        return service(ctx).checkCode(args.code)
      },
    }),
    offerResults: t.field({ type: Results, args: { id: t.arg.id({ required: true }) }, extensions: { access: read }, resolve: async (_, args, ctx) => answered(ctx, await service(ctx).results(String(args.id))) }),
    offerCodesExport: t.field({
      type: CodesExport,
      nullable: true,
      args: { id: t.arg.id({ required: true }) },
      extensions: { access: { ...read, permission: 'offers.export' } },
      resolve: (_, args, ctx) => exportsOf(ctx).read(String(args.id)),
    }),
  }))

  builder.mutationFields((t) => ({
    // A new offer without `id`; an edit names the revision it was read at.
    saveOffer: t.field({
      type: Saved,
      args: { id: t.arg.id(), revision: t.arg.int(), input: t.arg({ type: OfferInputType, required: true }) },
      extensions: { access: write(offersAudit.updated) },
      resolve: async (_, args, ctx) => {
        const i = args.input
        const input = {
          name: i.name,
          internalName: i.internalName ?? null,
          description: i.description ?? null,
          trigger: i.trigger,
          code: i.code ?? null,
          enabled: i.enabled,
          startsAt: instant(i.startsAt),
          endsAt: instant(i.endsAt),
          totalUsesLimit: i.totalUsesLimit ?? null,
          perCustomerLimit: i.perCustomerLimit ?? null,
          combines: i.combines,
          // Left out keeps an offer's switch as it is; a new offer's is on.
          ...(i.includeCustomisation === null || i.includeCustomisation === undefined ? {} : { includeCustomisation: i.includeCustomisation }),
          conditions: i.conditions.map(conditionIn),
          action: compact({
            ...i.action,
            amounts: amountsIn(i.action.amounts),
            cap: amountsIn(i.action.cap),
            targets: targetsIn(i.action.targets),
            exclude: i.action.exclude ? compact(i.action.exclude) : undefined,
            buy: i.action.buy ? compact({ ...i.action.buy, targets: targetsIn(i.action.buy.targets) }) : undefined,
            get: i.action.get ? compact({ ...i.action.get, targets: targetsIn(i.action.get.targets) }) : undefined,
            tiers: i.action.tiers?.map((tier) =>
              compact({ minimum: amountsIn(tier.minimum), percent: tier.percent, amounts: amountsIn(tier.amounts), name: tier.name, names: tier.names ? Object.fromEntries(tier.names.map((n) => [n.language, n.name])) : undefined }),
            ),
          }),
        } as unknown as OfferInput
        return answered(ctx, await service(ctx).save(args.id ? String(args.id) : null, args.revision ?? null, input))
      },
    }),
    // "Turn off" (N2): carts in progress lose it the next time they are priced (fact 16).
    pauseOffer: t.boolean({ args: { id: t.arg.id({ required: true }) }, extensions: { access: write(offersAudit.paused) }, resolve: async (_, args, ctx) => answered(ctx, await service(ctx).pause(String(args.id))) }),
    resumeOffer: t.boolean({ args: { id: t.arg.id({ required: true }) }, extensions: { access: write(offersAudit.resumed) }, resolve: async (_, args, ctx) => answered(ctx, await service(ctx).resume(String(args.id))) }),
    endOffer: t.boolean({ args: { id: t.arg.id({ required: true }) }, extensions: { access: write(offersAudit.ended) }, resolve: async (_, args, ctx) => answered(ctx, await service(ctx).end(String(args.id))) }),
    duplicateOffer: t.id({ args: { id: t.arg.id({ required: true }) }, extensions: { access: write(offersAudit.duplicated) }, resolve: async (_, args, ctx) => answered(ctx, await service(ctx).duplicate(String(args.id))) }),
    generateCodes: t.field({
      type: Batch,
      args: { offerId: t.arg.id({ required: true }), count: t.arg.int({ required: true }), prefix: t.arg.string(), length: t.arg.int() },
      extensions: { access: write(offersAudit.codesGenerated) },
      resolve: async (_, args, ctx) => answered(ctx, await service(ctx).generateCodes(String(args.offerId), { count: args.count, prefix: args.prefix ?? null, length: args.length ?? null })),
    }),
    // A job: the file is read back with offerCodesExport(id). An export is a read, so a read-only store allows it.
    exportOfferCodes: t.id({
      args: { batchId: t.arg.id({ required: true }) },
      extensions: { access: { ...read, permission: 'offers.export', whileReadOnly: true, audit: offerCodesExportAudit } },
      resolve: async (_, args, ctx) => {
        // A read-only support session reads the store's screens, never takes its codes away (ACCESS §8).
        const { caller } = actingCaller(ctx).context
        if (caller.kind === 'support' && caller.access === 'read') throw forbidden()
        const result = await exportsOf(ctx).request(String(args.batchId))
        if (!result.ok) throw new GraphQLError(words[result.reason], { extensions: { code: result.reason } })
        return result.jobId
      },
    }),
    deleteOffer: t.boolean({ args: { id: t.arg.id({ required: true }) }, extensions: { access: write(offersAudit.deleted) }, resolve: async (_, args, ctx) => answered(ctx, await service(ctx).remove(String(args.id))) }),
  }))
}
