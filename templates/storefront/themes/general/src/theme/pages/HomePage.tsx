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

const Head = ({ title, href, more }: { title: string; href: string; more: string }) => (
  <div className={styles.head}>
    <h2 className={styles.heading}>{title}</h2>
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

const everyday = [
  { key: 'home', src: 'tile-vases.webp' },
  { key: 'desk', src: 'tile-plant.webp' },
] as const

export const HomePage = () => {
  const { store, t } = useStorefront()
  const { collections } = useCollections({ first: 8 })
  const newest = useProducts({ sort: 'newest', first: 8 })
  const picks = useProducts({ sort: 'best-selling', first: 4 })

  return (
    <Layout>
      <section className={styles.top}>
        <div className={styles.heroCard}>
          <div className={styles.heroPicture}>
            <ThemeImage src="hero-flowers.webp" alt={t('home.hero.alt')} ratio={1.5} sizes="(min-width: 900px) 66vw, 100vw" className={styles.cover} />
          </div>
          <div className={styles.heroCopy}>
            <p className={styles.pill}>{t('home.hero.eyebrow')}</p>
            <h1 className={styles.heroTitle}>{t('home.hero.title')}</h1>
            <p className={styles.heroLead}>{store.description ?? t('home.hero.lead')}</p>
            <Link href="/collections/all/" className={styles.button}>
              {t('home.hero.shop')} <Arrow />
            </Link>
          </div>
        </div>
        <Link href="/collections/all/?sort=newest" className={styles.sideCard}>
          <span className={styles.sideCopy}>
            <span className={styles.sideEyebrow}>{t('home.side.eyebrow')}</span>
            <span className={styles.sideTitle}>{t('home.side.title')}</span>
            <span className={styles.sideMore}>
              {t('home.side.action')} <Arrow />
            </span>
          </span>
          <span className={styles.sidePicture}>
            <ThemeImage src="tile-mugs.webp" alt={t('home.side.alt')} ratio={0.66} sizes="(min-width: 900px) 30vw, 100vw" className={styles.cover} />
          </span>
        </Link>
      </section>

      {/* #713: nothing above the everyday tiles while loading, so an empty answer moves nothing. */}
      {collections.length ? (
        <section className={styles.section}>
          <Head title={t('home.departments.title')} href="/collections/all/" more={t('home.departments.all')} />
          <ul className={styles.departments}>
            {collections.map((c) => (
              <li key={c.id} className={styles.department}>
                <Link href={c.href} className={styles.departmentLink}>
                  <span className={styles.departmentPicture}>{c.image ? <Image image={c.image} alt="" ratio={1} sizes="140px" className={styles.cover} /> : null}</span>
                  <span className={styles.departmentName}>{c.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {newest.status !== 'error' ? (
        <section className={styles.section}>
          <Head title={t('home.newest.title')} href="/collections/all/?sort=newest" more={t('home.newest.all')} />
          {newest.products.length ? <Grid products={newest.products} /> : newest.status === 'loading' ? null : <p className={extras.empty}>{t('home.newest.empty')}</p>}
        </section>
      ) : null}

      <section className={styles.section}>
        <ul className={styles.everyday}>
          {everyday.map((e) => (
            <li key={e.key} className={styles.everydayItem}>
              <Link href="/collections/all/" className={styles.everydayLink}>
                <span className={styles.everydayCopy}>
                  <span className={styles.everydayTitle}>{t(`home.everyday.${e.key}.title`)}</span>
                  <span className={styles.everydayBody}>{t(`home.everyday.${e.key}.body`)}</span>
                  <span className={styles.more}>
                    {t('home.everyday.action')} <Arrow />
                  </span>
                </span>
                <span className={styles.everydayPicture}>
                  <ThemeImage src={e.src} alt={t(`home.everyday.${e.key}.alt`)} ratio={1} sizes="(min-width: 900px) 22vw, 40vw" className={styles.cover} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {picks.status === 'loading' || picks.products.length ? (
        <section className={styles.section}>
          <Head title={t('home.picks.title')} href="/collections/all/" more={t('home.picks.all')} />
          {picks.status === 'loading' ? <GridPlaceholder label={t('shop.listing.loading')} count={4} list={styles.grid} cell={styles.cell} /> : <Grid products={picks.products} />}
        </section>
      ) : null}

      <section className={styles.section}>
        <div className={styles.banner}>
          <div className={styles.bannerCopy}>
            <h2 className={styles.bannerTitle}>{t('home.banner.title')}</h2>
            <p className={styles.bannerBody}>{t('home.banner.body')}</p>
            <Link href="/collections/all/" className={styles.buttonSun}>
              {t('home.banner.action')} <Arrow />
            </Link>
          </div>
          <div className={styles.bannerPicture}>
            <ThemeImage src="banner-shelves.webp" alt={t('home.banner.alt')} ratio={1.6} sizes="(min-width: 900px) 55vw, 100vw" className={styles.cover} />
          </div>
        </div>
      </section>

      <section className={styles.section} aria-label={t('home.promises.label')}>
        <ul className={styles.promises}>
          {(['secure', 'track', 'save'] as const).map((k) => (
            <li key={k} className={styles.promise}>
              <span className={styles.promiseDot} aria-hidden="true" />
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
