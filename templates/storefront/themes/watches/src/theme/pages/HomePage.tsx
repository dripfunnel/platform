import { Image, Link, ThemeImage, useCollections, useProducts, useStorefront, type ProductCard as Card } from '@dripfunnel/storefront-core/theme'
import { HomeExtras } from '../components/HomeExtras'
import { Layout } from '../components/Layout'
import { GridPlaceholder, ProductCard } from '../components/ProductCard'
import { extras } from '../components/styles/extras'
import { home as styles } from '../components/styles/home'

const Head = ({ eyebrow, title }: { eyebrow: string; title: string }) => (
  <div className={styles.head}>
    <p className={styles.eyebrow}>{eyebrow}</p>
    <h2 className={styles.heading}>{title}</h2>
    <span className={styles.rule} aria-hidden="true" />
  </div>
)

const Grid = ({ products }: { products: readonly Card[] }) => (
  <ul className={styles.grid}>
    {products.map((p) => (
      <li key={p.id} className={styles.cell}>
        <ProductCard product={p} />
      </li>
    ))}
  </ul>
)

export const HomePage = () => {
  const { store, t } = useStorefront()
  const { collections } = useCollections({ first: 4 })
  const newest = useProducts({ sort: 'newest', first: 8 })
  const picks = useProducts({ sort: 'best-selling', first: 4 })

  return (
    <Layout>
      <section className={styles.hero}>
        <div className={styles.heroInner}>
          <div className={styles.heroCopy}>
            <p className={styles.heroEyebrow}>{t('home.hero.eyebrow')}</p>
            <h1 className={styles.heroTitle}>
              {t('home.hero.title')} <em className={styles.heroAccent}>{t('home.hero.accent')}</em>
            </h1>
            <p className={styles.heroLead}>{store.description ?? t('home.hero.lead')}</p>
            <div className={styles.actions}>
              <Link href="/collections/all/" className={styles.buttonGold}>
                {t('home.hero.shop')}
              </Link>
              <Link href="/collections/all/?sort=newest" className={styles.buttonOutline}>
                {t('home.hero.newest')}
              </Link>
            </div>
          </div>
          <div className={styles.heroPicture}>
            <ThemeImage src="hero-sunset.webp" alt={t('home.hero.alt')} ratio={1.5} sizes="(min-width: 900px) 55vw, 100vw" className={styles.cover} />
          </div>
        </div>
      </section>

      {/* #713: nothing above the craft section while loading, so an empty answer moves nothing. */}
      {collections.length ? (
        <section className={styles.section}>
          <Head eyebrow={t('home.collections.eyebrow')} title={t('home.collections.title')} />
          <ul className={styles.collections}>
            {collections.map((c) => (
              <li key={c.id} className={styles.collection}>
                <Link href={c.href} className={styles.collectionLink}>
                  <span className={styles.collectionPicture}>{c.image ? <Image image={c.image} alt="" ratio={1} sizes="(min-width: 900px) 25vw, 50vw" className={styles.collectionImage} /> : null}</span>
                  <span className={styles.collectionName}>{c.name}</span>
                  <span className={styles.collectionMore}>{t('home.collections.discover')}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {newest.status !== 'error' ? (
        <section className={styles.section}>
          <Head eyebrow={t('home.newest.eyebrow')} title={t('home.newest.title')} />
          {newest.products.length ? <Grid products={newest.products} /> : newest.status === 'loading' ? null : <p className={extras.empty}>{t('home.newest.empty')}</p>}
          {newest.products.length ? (
            <Link href="/collections/all/?sort=newest" className={styles.centerLink}>
              {t('home.newest.all')}
            </Link>
          ) : null}
        </section>
      ) : null}

      <section className={styles.craft}>
        <div className={styles.craftInner}>
          <div className={styles.mosaic}>
            <div className={styles.mosaicMain}>
              <ThemeImage src="story-movement.webp" alt={t('home.craft.movementAlt')} ratio={1.5} sizes="(min-width: 900px) 34vw, 100vw" className={styles.cover} />
            </div>
            <div className={styles.mosaicSide}>
              <ThemeImage src="story-pocket.webp" alt={t('home.craft.pocketAlt')} ratio={0.75} sizes="(min-width: 900px) 18vw, 45vw" className={styles.cover} />
            </div>
            <div className={styles.mosaicLow}>
              <ThemeImage src="story-gears.webp" alt={t('home.craft.gearsAlt')} ratio={1.5} sizes="(min-width: 900px) 18vw, 45vw" className={styles.cover} />
            </div>
          </div>
          <div className={styles.craftCopy}>
            <p className={styles.heroEyebrow}>{t('home.craft.eyebrow')}</p>
            <h2 className={styles.craftTitle}>{t('home.craft.title')}</h2>
            <p className={styles.craftBody}>{t('home.craft.body')}</p>
            <Link href="/about/" className={styles.buttonOutline}>
              {t('home.craft.more')}
            </Link>
          </div>
        </div>
      </section>

      {picks.status === 'loading' || picks.products.length ? (
        <section className={styles.section}>
          <Head eyebrow={t('home.picks.eyebrow')} title={t('home.picks.title')} />
          {picks.status === 'loading' ? <GridPlaceholder label={t('shop.listing.loading')} count={4} list={styles.grid} cell={styles.cell} /> : <Grid products={picks.products} />}
        </section>
      ) : null}

      <section className={styles.section}>
        <div className={styles.banner}>
          <ThemeImage src="banner-desk.webp" alt={t('home.banner.alt')} ratio={1.5} sizes="100vw" className={styles.cover} />
          <div className={styles.bannerShade} />
          <div className={styles.bannerCopy}>
            <p className={styles.heroEyebrow}>{t('home.banner.eyebrow')}</p>
            <h2 className={styles.bannerTitle}>{t('home.banner.title')}</h2>
            <Link href="/collections/all/" className={styles.buttonGold}>
              {t('home.banner.action')}
            </Link>
          </div>
        </div>
      </section>

      <section className={styles.section} aria-label={t('home.promises.label')}>
        <ul className={styles.promises}>
          <li className={styles.promise}>
            <p className={styles.promiseTitle}>{t('home.promises.secure.title')}</p>
            <p className={styles.promiseBody}>{t('home.promises.secure.body')}</p>
          </li>
          <li className={styles.promise}>
            <p className={styles.promiseTitle}>{t('home.promises.track.title')}</p>
            <p className={styles.promiseBody}>{t('home.promises.track.body')}</p>
          </li>
          <li className={styles.promise}>
            <p className={styles.promiseTitle}>{t('home.promises.save.title')}</p>
            <p className={styles.promiseBody}>{t('home.promises.save.body')}</p>
          </li>
        </ul>
      </section>

      <section className={styles.section}>
        <div className={styles.signup}>
          <p className={styles.eyebrow}>{t('home.signup.eyebrow')}</p>
          <h2 className={styles.signupTitle}>{t('home.signup.title')}</h2>
          <p className={styles.signupBody}>{t('home.signup.body')}</p>
          <Link href="/register/" className={styles.buttonDark}>
            {t('home.signup.action')}
          </Link>
        </div>
      </section>
      <HomeExtras collections={collections} />
    </Layout>
  )
}
