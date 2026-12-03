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

const Grid = ({ products }: { products: readonly Card[] }) => (
  <ul className={styles.grid}>
    {products.map((p) => (
      <li key={p.id} className={styles.cell}>
        <ProductCard product={p} />
      </li>
    ))}
  </ul>
)

const steps = [
  { key: 'plant', src: 'tile-soil.webp' },
  { key: 'water', src: 'tile-water.webp' },
  { key: 'harvest', src: 'tile-herbs.webp' },
] as const

export const HomePage = () => {
  const { store, t } = useStorefront()
  const { collections } = useCollections({ first: 4 })
  const newest = useProducts({ sort: 'newest', first: 8 })
  const picks = useProducts({ sort: 'best-selling', first: 4 })

  return (
    <Layout>
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.tag}>{t('home.hero.eyebrow')}</p>
          <h1 className={styles.heroTitle}>{t('home.hero.title')}</h1>
          <p className={styles.lead}>{store.description ?? t('home.hero.lead')}</p>
          <div className={styles.actions}>
            <Link href="/collections/all/" className={styles.button}>
              {t('home.hero.shop')} <Arrow />
            </Link>
            <Link href="/collections/all/?sort=newest" className={styles.buttonOutline}>
              {t('home.hero.newest')}
            </Link>
          </div>
        </div>
        <div className={styles.heroPicture}>
          <ThemeImage src="hero-greenhouse.webp" alt={t('home.hero.alt')} ratio={1.5} sizes="(min-width: 900px) 55vw, 100vw" className={styles.cover} />
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.headCopy}>
          <p className={styles.eyebrow}>{t('home.steps.eyebrow')}</p>
          <h2 className={styles.heading}>{t('home.steps.title')}</h2>
        </div>
        <ol className={styles.steps}>
          {steps.map((s, i) => (
            <li key={s.key} className={styles.step}>
              <div className={styles.stepPicture}>
                <ThemeImage src={s.src} alt={t(`home.steps.${s.key}.alt`)} ratio={1.25} sizes="(min-width: 900px) 30vw, 100vw" className={styles.cover} />
                <span className={styles.stepNumber} aria-hidden="true">
                  {i + 1}
                </span>
              </div>
              <h3 className={styles.stepTitle}>{t(`home.steps.${s.key}.title`)}</h3>
              <p className={styles.stepBody}>{t(`home.steps.${s.key}.body`)}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* #713: below the growing guide, so an empty answer moves nothing above it. */}
      {collections.length ? (
        <section className={styles.section}>
          <Head eyebrow={t('home.collections.eyebrow')} title={t('home.collections.title')} href="/collections/all/" more={t('home.collections.all')} />
          <ul className={styles.tiles}>
            {collections.map((c) => (
              <li key={c.id} className={styles.tile}>
                <Link href={c.href} className={styles.tileLink}>
                  {c.image ? <Image image={c.image} alt="" ratio={1} sizes="(min-width: 900px) 25vw, 50vw" className={styles.tileImage} /> : null}
                  <span className={styles.tileName}>{c.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {newest.status !== 'error' ? (
        <section className={styles.section}>
          <Head eyebrow={t('home.newest.eyebrow')} title={t('home.newest.title')} href="/collections/all/?sort=newest" more={t('home.newest.all')} />
          {newest.products.length ? <Grid products={newest.products} /> : newest.status === 'loading' ? null : <p className={extras.empty}>{t('home.newest.empty')}</p>}
        </section>
      ) : null}

      <section className={styles.section}>
        <div className={styles.banner}>
          <div className={styles.bannerCopy}>
            <p className={styles.eyebrowLight}>{t('home.banner.eyebrow')}</p>
            <h2 className={styles.bannerTitle}>{t('home.banner.title')}</h2>
            <p className={styles.bannerBody}>{t('home.banner.body')}</p>
            <Link href="/about/" className={styles.buttonLight}>
              {t('home.banner.action')} <Arrow />
            </Link>
          </div>
          <div className={styles.bannerPicture}>
            <ThemeImage src="banner-window.webp" alt={t('home.banner.alt')} ratio={1.5} sizes="(min-width: 900px) 55vw, 100vw" className={styles.cover} />
          </div>
        </div>
      </section>

      {picks.status === 'loading' || picks.products.length ? (
        <section className={styles.section}>
          <Head eyebrow={t('home.picks.eyebrow')} title={t('home.picks.title')} href="/collections/all/" more={t('home.picks.all')} />
          {picks.status === 'loading' ? <GridPlaceholder label={t('shop.listing.loading')} count={4} list={styles.grid} cell={styles.cell} /> : <Grid products={picks.products} />}
        </section>
      ) : null}

      <section className={styles.section} aria-label={t('home.promises.label')}>
        <ul className={styles.promises}>
          {(['secure', 'track', 'save'] as const).map((k) => (
            <li key={k} className={styles.promise}>
              <p className={styles.promiseTitle}>{t(`home.promises.${k}.title`)}</p>
              <p className={styles.promiseBody}>{t(`home.promises.${k}.body`)}</p>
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
