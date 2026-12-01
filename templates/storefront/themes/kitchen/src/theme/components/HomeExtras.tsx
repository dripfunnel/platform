import { Link, useCollectionProducts, useMenuGroups, useStorefront, type CollectionCard } from '@dripfunnel/storefront-core/theme'
import { GridPlaceholder, ProductGrid } from './ProductCard'
import { extras as styles } from './styles/extras'
import { shop } from './styles/shop'

/** Up to eight of a collection's products under a heading; nothing while it has none. */
const CollectionRow = ({ collection, title }: { collection: CollectionCard | undefined; title: string }) => {
  const { t } = useStorefront()
  const { status, products } = useCollectionProducts(collection)
  if (!collection || (status !== 'loading' && !products.length)) return null
  return (
    <section className={styles.band}>
      <div className={styles.head}>
        <h2 className={shop.heading}>{title}</h2>
        <Link href={collection.href} className={shop.textLink}>
          {t('home.newest.all')}
        </Link>
      </div>
      {status === 'loading' ? <GridPlaceholder label={t('shop.listing.loading')} count={4} /> : <ProductGrid products={products} />}
    </section>
  )
}

/**
 * The home page's last sections: the first collection's products as Featured, the second's under its name, and each
 * menu item with children as a card of its links. They come last, as they fill in late (the publish gate's layout shift).
 */
export const HomeExtras = ({ collections }: { collections: readonly CollectionCard[] }) => {
  const { t } = useStorefront()
  const groups = useMenuGroups()
  return (
    <>
      <CollectionRow collection={collections[0]} title={t('home.featured.title')} />
      <CollectionRow collection={collections[1]} title={collections[1]?.name ?? ''} />
      {groups.length ? (
        <section className={styles.band}>
          <h2 className={shop.heading}>{t('home.range.title')}</h2>
          <ul className={styles.range}>
            {groups.map((group) => (
              <li key={group.id} className={styles.rangeCard}>
                <Link href={group.href} className={styles.rangeName}>
                  {group.label}
                </Link>
                <ul className={styles.rangeLinks}>
                  {group.children.map((child) => (
                    <li key={child.id}>
                      <Link href={child.href} className={styles.rangeLink}>
                        {child.label}
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link href={group.href} className={shop.textLink}>
                  {t('home.range.shopAll', { name: group.label })}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  )
}
