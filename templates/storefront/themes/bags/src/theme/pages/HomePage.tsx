import { Image, Link, ThemeImage, useCollections, useProducts, useStorefront, type ProductCard as Card } from '@dripfunnel/storefront-core/theme'
import { HomeExtras } from '../components/HomeExtras'
import { Layout } from '../components/Layout'
import { GridPlaceholder, ProductCard } from '../components/ProductCard'
import { extras } from '../components/styles/extras'
import { home as styles } from '../components/styles/home'

const Arrow = () => (
  <svg className={styles.arrow} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M5 12h14 M13 6l6 6-6 6" />
  </svg>
)

const Head = ({ eyebrow, title, href, more }: { eyebrow: string; title: string; href: string; more: string }) => (
  <div className={styles.head}>
    <div className={styles.headCopy}>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <h2 className={styles.heading}>{title}</h2>
    </div>
    <Link href={href} className={styles.more}>
      {more} <Arrow />
    </Link>
  </div>
)

const Grid = ({ products, wide }: { products: readonly Card[]; wide: boolean }) => (
  <ul className={wide ? styles.gridFour : styles.gridThree}>
    {products.map((p) => (
      <li key={p.id} className={styles.cell}>
        <ProductCard product={p} />
      </li>
    ))}
  </ul>
)

const journeys = [
  { key: 'pack', src: 'story-packed.webp', href: '/collections/all/' },
  { key: 'weekend', src: 'story-duffel.webp', href: '/collections/all/?sort=newest' },
  { key: 'classic', src: 'story-vintage.webp', href: '/about/' },
] as const

export const HomePage = () => {
  const { store, t } = useStorefront()
  const { collections } = useCollections({ first: 4 })
  const newest = useProducts({ sort: 'newest', first: 6 })
  const picks = useProducts({ sort: 'best-selling', first: 4 })

  return (
    <Layout>
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.pill}>{t('home.hero.eyebrow')}</p>
          <h1 className={styles.heroTitle}>
            {t('home.hero.title')} <span className={styles.accent}>{t('home.hero.accent')}</span>
          </h1>
          <p className={styles.lead}>{store.description ?? t('home.hero.lead')}</p>
          <div className={styles.actions}>
            <Link href="/collections/all/" className={styles.button}>
              {t('home.hero.shop')} <Arrow />
            </Link>
            <Link href="/collections/all/?sort=newest" className={styles.quiet}>
              {t('home.hero.newest')}
            </Link>
          </div>
        </div>
        <div className={styles.heroPicture}>
          <ThemeImage src="hero-trail.webp" alt={t('home.hero.alt')} ratio={1.5} sizes="(min-width: 900px) 55vw, 100vw" className={styles.cover} />
        </div>
      </section>

      {/* #713: nothing above the journeys while loading, so an empty answer moves nothing. */}
      {collections.length ? (
        <section className={styles.section}>
          <Head eyebrow={t('home.collections.eyebrow')} title={t('home.collections.title')} href="/collections/all/" more={t('home.collections.all')} />
          <ul className={styles.cards}>
            {collections.map((c) => (
              <li key={c.id} className={styles.cardItem}>
                <Link href={c.href} className={styles.cardLink}>
                  {c.image ? <Image image={c.image} alt="" ratio={1.33} sizes="(min-width: 900px) 50vw, 100vw" className={styles.cardImage} /> : null}
                  <span className={styles.cardLabel}>
                    {c.name} <Arrow />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {newest.status !== 'error' ? (
        <section className={styles.section}>
          <Head eyebrow={t('home.newest.eyebrow')} title={t('home.newest.title')} href="/collections/all/?sort=newest" more={t('home.newest.all')} />
          {newest.products.length ? <Grid products={newest.products} wide={false} /> : newest.status === 'loading' ? null : <p className={extras.empty}>{t('home.newest.empty')}</p>}
        </section>
      ) : null}

      <section className={styles.section}>
        <div className={styles.headCopy}>
          <p className={styles.eyebrow}>{t('home.journeys.eyebrow')}</p>
          <h2 className={styles.heading}>{t('home.journeys.title')}</h2>
        </div>
        <ul className={styles.journeys}>
          {journeys.map((j) => (
            <li key={j.key} className={styles.journey}>
              <div className={styles.journeyPicture}>
                <ThemeImage src={j.src} alt={t(`home.journeys.${j.key}.alt`)} ratio={1.5} sizes="(min-width: 900px) 33vw, 100vw" className={styles.cover} />
              </div>
              <h3 className={styles.journeyTitle}>{t(`home.journeys.${j.key}.title`)}</h3>
              <p className={styles.journeyBody}>{t(`home.journeys.${j.key}.body`)}</p>
              <Link href={j.href} className={styles.more}>
                {t(`home.journeys.${j.key}.action`)} <Arrow />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section}>
        <div className={styles.banner}>
          <div className={styles.bannerPicture}>
            <ThemeImage src="banner-ridge.webp" alt={t('home.banner.alt')} ratio={1.5} sizes="100vw" className={styles.cover} />
          </div>
          <div className={styles.bannerCard}>
            <p className={styles.eyebrowLight}>{t('home.banner.eyebrow')}</p>
            <h2 className={styles.bannerTitle}>{t('home.banner.title')}</h2>
            <p className={styles.bannerBody}>{t('home.banner.body')}</p>
            <Link href="/collections/all/" className={styles.buttonLight}>
              {t('home.banner.action')} <Arrow />
            </Link>
          </div>
        </div>
      </section>

      {picks.status === 'loading' || picks.products.length ? (
        <section className={styles.section}>
          <Head eyebrow={t('home.picks.eyebrow')} title={t('home.picks.title')} href="/collections/all/" more={t('home.picks.all')} />
          {picks.status === 'loading' ? <GridPlaceholder label={t('shop.listing.loading')} count={4} list={styles.gridFour} cell={styles.cell} /> : <Grid products={picks.products} wide />}
        </section>
      ) : null}

      <section className={styles.section} aria-label={t('home.promises.label')}>
        <ul className={styles.promises}>
          {(['secure', 'track', 'save'] as const).map((k, i) => (
            <li key={k} className={styles.promise}>
              <span className={styles.promiseNumber} aria-hidden="true">
                {i + 1}
              </span>
              <span className={styles.promiseCopy}>
                <span className={styles.promiseTitle}>{t(`home.promises.${k}.title`)}</span>
                <span className={styles.promiseBody}>{t(`home.promises.${k}.body`)}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section}>
        <div className={styles.signup}>
          <h2 className={styles.signupTitle}>{t('home.signup.title')}</h2>
          <p className={styles.signupBody}>{t('home.signup.body')}</p>
          <Link href="/register/" className={styles.button}>
            {t('home.signup.action')}
          </Link>
        </div>
      </section>
      <HomeExtras collections={collections} />
    </Layout>
  )
}
