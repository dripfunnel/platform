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

const duo = [
  { key: 'cook', src: 'tile-board.webp' },
  { key: 'serve', src: 'tile-plates.webp' },
] as const

export const HomePage = () => {
  const { store, t } = useStorefront()
  const { collections } = useCollections({ first: 4 })
  const newest = useProducts({ sort: 'newest', first: 8 })
  const picks = useProducts({ sort: 'best-selling', first: 4 })

  return (
    <Layout>
      <section className={styles.hero}>
        <div className={styles.heroPicture}>
          <ThemeImage src="hero-steam.webp" alt={t('home.hero.alt')} ratio={1.5} sizes="100vw" className={styles.cover} />
        </div>
        <div className={styles.heroShade} />
        <div className={styles.heroCopy}>
          <p className={styles.heroEyebrow}>{t('home.hero.eyebrow')}</p>
          <h1 className={styles.heroTitle}>
            {t('home.hero.title')} <span className={styles.heroAccent}>{t('home.hero.accent')}</span>
          </h1>
          <p className={styles.heroLead}>{store.description ?? t('home.hero.lead')}</p>
          <div className={styles.actions}>
            <Link href="/collections/all/" className={styles.buttonMustard}>
              {t('home.hero.shop')} <Arrow />
            </Link>
            <Link href="/collections/all/?sort=newest" className={styles.buttonGhost}>
              {t('home.hero.newest')}
            </Link>
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <ul className={styles.duo}>
          {duo.map((d) => (
            <li key={d.key} className={styles.duoItem}>
              <Link href="/collections/all/" className={styles.duoLink}>
                <span className={styles.duoPicture}>
                  <ThemeImage src={d.src} alt={t(`home.duo.${d.key}.alt`)} ratio={1.5} sizes="(min-width: 900px) 50vw, 100vw" className={styles.cover} />
                </span>
                <span className={styles.duoCopy}>
                  <span className={styles.duoLabel}>{t(`home.duo.${d.key}.label`)}</span>
                  <span className={styles.duoTitle}>{t(`home.duo.${d.key}.title`)}</span>
                  <span className={styles.duoMore}>
                    {t('home.duo.action')} <Arrow />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* #713: below the cook and serve tiles, so an empty answer moves nothing above it. */}
      {collections.length ? (
        <section className={styles.section}>
          <Head eyebrow={t('home.collections.eyebrow')} title={t('home.collections.title')} href="/collections/all/" more={t('home.collections.all')} />
          <ul className={styles.cards}>
            {collections.map((c) => (
              <li key={c.id} className={styles.card}>
                <Link href={c.href} className={styles.cardLink}>
                  <span className={styles.cardPicture}>{c.image ? <Image image={c.image} alt="" ratio={1.5} sizes="(min-width: 900px) 25vw, 50vw" className={styles.cardImage} /> : null}</span>
                  <span className={styles.cardLabel}>{t('home.collections.label')}</span>
                  <span className={styles.cardName}>{c.name}</span>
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

      <section className={styles.story}>
        <div className={styles.storyPicture}>
          <ThemeImage src="tile-herbs.webp" alt={t('home.story.alt')} ratio={1.5} sizes="(min-width: 900px) 50vw, 100vw" className={styles.cover} />
        </div>
        <div className={styles.storyCopy}>
          <p className={styles.eyebrow}>{t('home.story.eyebrow')}</p>
          <h2 className={styles.heading}>{t('home.story.title')}</h2>
          <p className={styles.storyBody}>{t('home.story.body')}</p>
          <Link href="/about/" className={styles.button}>
            {t('home.story.more')} <Arrow />
          </Link>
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
          <ThemeImage src="banner-stove.webp" alt={t('home.banner.alt')} ratio={1.6} sizes="100vw" className={styles.cover} />
          <div className={styles.bannerShade} />
          <div className={styles.bannerCopy}>
            <h2 className={styles.bannerTitle}>{t('home.banner.title')}</h2>
            <p className={styles.bannerBody}>{t('home.banner.body')}</p>
            <Link href="/collections/all/" className={styles.buttonMustard}>
              {t('home.banner.action')} <Arrow />
            </Link>
          </div>
        </div>
      </section>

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
          <Link href="/register/" className={styles.buttonMustard}>
            {t('home.signup.action')}
          </Link>
        </div>
      </section>
      <HomeExtras collections={collections} />
    </Layout>
  )
}
