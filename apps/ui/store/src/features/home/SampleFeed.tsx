import { Icon } from '@dripfunnel/shared/ui'
import { Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { loadCollections, type CollectionSummary } from '../../api/collections'
import { loadImport, type CatalogImport } from '../../api/imports'
import { loadProducts, type ProductRow } from '../../api/products'
import { harnessSearch } from '../../harness'
import { fill, formatCount, messages, plural } from '../../messages'
import { AssetImage } from '../common/AssetImage'
import { runSample } from '../common/sampleRun'
import { moneyText } from '../orders/orderView'

const words = messages.home.setup.sample
const action = messages.sampleCatalog

const revealMs = 350
const shown = 5

const newest = { filter: 'all', search: '', supplier: '', sort: 'updated' } as const
/** How far the shop's products are read before the sample; past it, or on a failed read, the feed lists no names. */
const maxBeforePages = 20
/** How many pages one poll follows while every row on them is new. */
const maxNewPages = 5
/** How long, and how often, the feed waits for photos still coming after the import is done. */
const photoWaitMs = 60_000
const photoPollMs = 2000

/** Every product the shop has, or null when that can't be read in full. */
const productIds = async (): Promise<Set<string> | null> => {
  const ids = new Set<string>()
  let after: string | null = null
  for (let n = 0; n < maxBeforePages; n++) {
    const page = await loadProducts(newest, { after })
    for (const row of page.rows) ids.add(row.id)
    if (!page.next) return ids
    after = page.next
  }
  return null
}

/**
 * The sample's products as they now are, newest first, listed ones included so a photo that arrived since shows; pages are
 * followed until one reaches a product already seen.
 */
const sampleProducts = async (known: Set<string>, listed: (id: string) => boolean): Promise<ProductRow[]> => {
  const rows: ProductRow[] = []
  let after: string | null = null
  for (let n = 0; n < maxNewPages; n++) {
    const page = await loadProducts(newest, { after })
    rows.push(...page.rows.filter((r) => !known.has(r.id)))
    if (!page.next || page.rows.some((r) => known.has(r.id) || listed(r.id))) break
    after = page.next
  }
  return rows
}

type Feed = { kind: 'idle' } | { kind: 'adding'; job: CatalogImport | null } | { kind: 'done'; job: CatalogImport | null } | { kind: 'handedOver'; job: CatalogImport | null } | { kind: 'failed'; message: string }

/**
 * "Add sample catalog" on Home (CATALOG-DESIGN A4, K13a), shown as it happens: each product appears as the import makes
 * it, read from the product list, then the collections the sample makes as it finishes. Nothing here is invented.
 */
export const SampleFeed = ({ onStart, onDone, others }: { onStart: () => void; onDone: (collections: boolean) => void; others: ReactNode }) => {
  const navigate = useNavigate()
  const [feed, setFeed] = useState<Feed>({ kind: 'idle' })
  const [products, setProducts] = useState<ProductRow[]>([])
  const [collections, setCollections] = useState<CollectionSummary[]>([])
  const [revealed, setRevealed] = useState(0)
  const [all, setAll] = useState({ products: false, collections: false })
  const [slow, setSlow] = useState(false)
  const alive = useRef(true)
  // StrictMode mounts twice in development: the second mount must mark the screen alive again.
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const start = async () => {
    // A retry starts clean: nothing from a failed run stays listed.
    setProducts([])
    setCollections([])
    setRevealed(0)
    setAll({ products: false, collections: false })
    setSlow(false)
    setFeed({ kind: 'adding', job: null })
    onStart()
    // What the shop had before, so only what the sample adds is listed; when that can't be read, no names are.
    const [known, beforeCollections] = await Promise.all([productIds().catch(() => null), loadCollections().then((c) => new Set(c.map((r) => r.id)), () => null)])
    const listed = new Map<string, ProductRow>()
    const order: string[] = []
    const readProducts = async () => {
      const fresh = known ? await sampleProducts(known, (r) => listed.has(r)).catch(() => null) : null
      if (!fresh || !alive.current) return
      // Oldest first, so each new product lands at the bottom; a later read only fills in a photo that arrived.
      for (const row of fresh.reverse()) {
        if (!listed.has(row.id)) order.push(row.id)
        listed.set(row.id, row)
      }
      setProducts(order.flatMap((r) => listed.get(r) ?? []))
    }
    const outcome = await runSample({
      followPastWait: true,
      alive: () => alive.current,
      onHandOver: () => setSlow(true),
      onRead: async (job) => {
        await readProducts()
        if (alive.current) setFeed({ kind: 'adding', job })
      },
    })
    if (outcome.kind === 'stopped') return
    if (outcome.kind === 'refused' || outcome.kind === 'failed') return setFeed({ kind: 'failed', message: outcome.kind === 'refused' ? outcome.message : action.refused.other })
    // Still going at the follow limit: Home stops reading, and the shell's banner follows it to the end.
    if (outcome.kind === 'handedOver') {
      setSlow(true)
      return setFeed({ kind: 'handedOver', job: outcome.job })
    }
    const made = beforeCollections ? await loadCollections().then((c) => c.filter((r) => !beforeCollections.has(r.id)), (): CollectionSummary[] => []) : []
    if (!alive.current) return
    setCollections(made)
    setFeed({ kind: 'done', job: outcome.job })
    onDone(made.length > 0)
    // An import is done before its photos are all in (`photosPending`), so their rows are read until they are.
    let job = outcome.job
    const until = Date.now() + photoWaitMs
    while (job.photosPending > 0 && Date.now() < until && alive.current) {
      await new Promise((resolve) => setTimeout(resolve, photoPollMs))
      job = (await loadImport(job.id).catch(() => null)) ?? job
      await readProducts()
    }
  }

  // The collections arrive together when the import finishes; they're shown one after another.
  useEffect(() => {
    if (revealed >= collections.length) return
    const timer = setTimeout(() => setRevealed((n) => n + 1), revealMs)
    return () => clearTimeout(timer)
  }, [revealed, collections.length])

  if (feed.kind === 'idle')
    return (
      <div className="df-setup-actions">
        <button type="button" className="df-button df-button--primary" onClick={() => void start()}>
          <Icon name="spark" size={16} /> {action.add}
        </button>
        {others}
      </div>
    )
  if (feed.kind === 'failed')
    return (
      <div className="df-sample-feed">
        <p className="df-sample-failure" role="alert">
          {feed.message}
        </p>
        <div className="df-setup-actions">
          <button type="button" className="df-button" onClick={() => void start()}>
            {action.add}
          </button>
          {others}
        </div>
      </div>
    )

  const job = feed.job
  const adding = feed.kind === 'adding'
  const total = job?.products ?? 0
  const productRows = all.products ? products : products.slice(-shown)
  const collectionRows = collections.slice(0, revealed).slice(0, all.collections ? undefined : shown)
  return (
    <div className="df-sample-feed">
      <p className="df-sample-intro">{words.intro}</p>
      <section className="df-sample-panel" aria-label={words.products}>
        <header className="df-sample-panel-head">
          <strong>{words.products}</strong>
          <span className="df-home-mono" role="status">
            {adding && total > 0 ? fill(words.of, { done: formatCount(job?.done ?? 0), total: formatCount(total) }) : fill(words.created, { count: formatCount(job?.created ?? products.length) })}
          </span>
        </header>
        {adding && total > 0 && (
          <div className="df-sample-bar" aria-hidden="true">
            <span style={{ width: `${Math.min(100, ((job?.done ?? 0) / total) * 100)}%` }} />
          </div>
        )}
        <ul className="df-sample-rows">
          {productRows.map((row) => (
            <li key={row.id} className="df-sample-row">
              {row.photoUrl ? <AssetImage className="df-sample-thumb" url={row.photoUrl} alt="" placeholder="" /> : <span className="df-sample-thumb df-sample-thumb--waiting" title={words.noPhoto} />}
              <span className="df-sample-row-text">
                <span className="df-sample-row-name">{row.name}</span>
                {row.minPrice && <span className="df-sample-row-meta">{moneyText(row.minPrice)}</span>}
              </span>
              <Link className="df-sample-open" to="/products/$productId" params={{ productId: row.id }} search={(prev) => harnessSearch(prev)} aria-label={row.name}>
                <Icon name="forward" size={16} />
              </Link>
            </li>
          ))}
          {adding && (
            <li className="df-sample-row df-sample-row--next" aria-hidden="true">
              <span className="df-sample-thumb df-sample-thumb--waiting" />
              <span className="df-sample-row-text">
                <span className="df-sample-skeleton" />
              </span>
            </li>
          )}
        </ul>
        {products.length > shown && !all.products && (
          <button type="button" className="df-sample-more" onClick={() => setAll((a) => ({ ...a, products: true }))}>
            {fill(words.showAll, { count: formatCount(products.length) })}
          </button>
        )}
      </section>
      {(feed.kind === 'done' || (job && job.done > 0 && job.done === total)) && (
        <section className="df-sample-panel" aria-label={words.collections}>
          <header className="df-sample-panel-head">
            <strong>{words.collections}</strong>
            <span className="df-home-mono">{fill(words.created, { count: formatCount(revealed) })}</span>
          </header>
          {feed.kind !== 'done' && <p className="df-sample-waiting">{words.collectionsWaiting}</p>}
          <ul className="df-sample-rows">
            {collectionRows.map((c) => (
              <li key={c.id} className="df-sample-row">
                <span className="df-sample-thumb df-sample-thumb--collection" aria-hidden="true">
                  <Icon name="collections" size={18} />
                </span>
                <span className="df-sample-row-text">
                  <span className="df-sample-row-name">{c.name}</span>
                  <span className="df-sample-row-meta">{fill(plural(words.inCollection, c.products), { count: formatCount(c.products) })}</span>
                </span>
              </li>
            ))}
          </ul>
          {revealed >= collections.length && collections.length > shown && !all.collections && (
            <button type="button" className="df-sample-more" onClick={() => setAll((a) => ({ ...a, collections: true }))}>
              {fill(words.showAll, { count: formatCount(collections.length) })}
            </button>
          )}
        </section>
      )}
      {feed.kind === 'done' || feed.kind === 'handedOver' ? (
        <div className="df-sample-done">
          <span>{feed.kind === 'done' ? words.doneNote : words.slow}</span>
          <button type="button" className="df-button" onClick={() => void navigate({ to: '/products', search: (prev) => harnessSearch(prev) })}>
            {words.openProducts}
          </button>
        </div>
      ) : (
        slow && <p className="df-sample-waiting">{words.slow}</p>
      )}
    </div>
  )
}
