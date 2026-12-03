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

export const HomePage = () => {
  const { store, t } = useStorefront()
  const { collections } = useCollections({ first: 5 })
  const newest = useProducts({ sort: 'newest', first: 8 })
  const picks = useProducts({ sort: 'best-selling', first: 4 })

  return (
    <Layout>
      <section className={styles.hero}>
        <div className={styles.heroInner}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>{t('home.hero.eyebrow')}</p>
            <h1 className={styles.heroTitle}>
              {t('home.hero.title')} <span className={styles.heroAccent}>{t('home.hero.accent')}</span>
            </h1>
            <p className={styles.heroLead}>{store.description ?? t('home.hero.lead')}</p>
            <div className={styles.actions}>
              <Link href="/collections/all/" className={styles.buttonSolid}>
                {t('home.hero.shop')}
              </Link>
              <Link href="/collections/all/?sort=newest" className={styles.buttonOutline}>
                {t('home.hero.newest')}
              </Link>
            </div>
          </div>
          <div className={styles.heroPicture}>
            <ThemeImage src="hero-shoe.webp" alt={t('home.hero.alt')} ratio={1.5} sizes="(min-width: 900px) 55vw, 100vw" className={styles.heroShoe} />
          </div>
        </div>
      </section>

      {/* #713: nothing above the story while loading, so an empty answer moves nothing. */}
      {collections.length ? (
        <section className={styles.section}>
          <Head eyebrow={t('home.styles.eyebrow')} title={t('home.styles.title')} href="/collections/all/" more={t('home.styles.all')} />
          <ul className={styles.styles}>
            {collections.map((c) => (
              <li key={c.id} className={styles.style}>
                <Link href={c.href} className={styles.styleLink}>
                  {c.image ? <Image image={c.image} alt="" ratio={0.75} sizes="(min-width: 900px) 25vw, 70vw" className={styles.styleImage} /> : null}
                  <span className={styles.styleName}>{c.name}</span>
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
        <ul className={styles.duo}>
          <li className={styles.duoItem}>
            <Link href="/collections/all/" className={styles.duoLink}>
              <ThemeImage src="tile-grass.webp" alt={t('home.duo.everydayAlt')} ratio={1.5} sizes="(min-width: 900px) 50vw, 100vw" className={styles.duoImage} />
              <span className={styles.duoCopy}>
                <span className={styles.duoTitle}>{t('home.duo.everyday')}</span>
                <span className={styles.duoMore}>
                  {t('home.duo.shop')} <Arrow />
                </span>
              </span>
            </Link>
          </li>
          <li className={styles.duoItem}>
            <Link href="/collections/all/?sort=newest" className={styles.duoLink}>
              <ThemeImage src="tile-deck.webp" alt={t('home.duo.freshAlt')} ratio={1.5} sizes="(min-width: 900px) 50vw, 100vw" className={styles.duoImage} />
              <span className={styles.duoCopy}>
                <span className={styles.duoTitle}>{t('home.duo.fresh')}</span>
                <span className={styles.duoMore}>
                  {t('home.duo.shop')} <Arrow />
                </span>
              </span>
            </Link>
          </li>
        </ul>
      </section>

      <section className={styles.court}>
        <div className={styles.courtInner}>
          <div className={styles.courtPicture}>
            <ThemeImage src="story-lace.webp" alt={t('home.fit.alt')} ratio={1.5} sizes="(min-width: 900px) 50vw, 100vw" className={styles.cover} />
          </div>
          <div className={styles.courtCopy}>
            <p className={styles.courtEyebrow}>{t('home.fit.eyebrow')}</p>
            <h2 className={styles.courtTitle}>{t('home.fit.title')}</h2>
            <p className={styles.courtBody}>{t('home.fit.body')}</p>
            <div className={styles.actions}>
              <Link href="/help/" className={styles.buttonPop}>
                {t('home.fit.help')} <Arrow />
              </Link>
              <Link href="/about/" className={styles.courtLink}>
                {t('home.fit.story')}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {picks.status === 'loading' || picks.products.length ? (
        <section className={styles.section}>
          <Head eyebrow={t('home.picks.eyebrow')} title={t('home.picks.title')} href="/collections/all/" more={t('home.picks.all')} />
          {picks.status === 'loading' ? <GridPlaceholder label={t('shop.listing.loading')} count={4} list={styles.grid} cell={styles.cell} /> : <Grid products={picks.products} />}
        </section>
      ) : null}

      <section className={styles.section}>
        <div className={styles.banner}>
          <ThemeImage src="banner-white.webp" alt={t('home.banner.alt')} ratio={1.66} sizes="100vw" className={styles.cover} />
          <div className={styles.bannerShade} />
          <div className={styles.bannerCopy}>
            <h2 className={styles.bannerTitle}>{t('home.banner.title')}</h2>
            <p className={styles.bannerBody}>{t('home.banner.body')}</p>
            <Link href="/collections/all/" className={styles.buttonLight}>
              {t('home.banner.action')} <Arrow />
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
