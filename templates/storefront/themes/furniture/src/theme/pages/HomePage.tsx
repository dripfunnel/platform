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
  const { collections } = useCollections({ first: 4 })
  const newest = useProducts({ sort: 'newest', first: 8 })
  const picks = useProducts({ sort: 'best-selling', first: 4 })

  return (
    <Layout>
      <section className={styles.hero}>
        <div className={styles.heroPicture}>
          <ThemeImage src="hero-chairs.webp" alt={t('home.hero.alt')} ratio={1.5} sizes="100vw" className={styles.cover} />
        </div>
        <div className={styles.heroCard}>
          <p className={styles.eyebrowLight}>{t('home.hero.eyebrow')}</p>
          <h1 className={styles.heroTitle}>{t('home.hero.title')}</h1>
          <p className={styles.heroLead}>{store.description ?? t('home.hero.lead')}</p>
          <div className={styles.actions}>
            <Link href="/collections/all/" className={styles.buttonLight}>
              {t('home.hero.shop')} <Arrow />
            </Link>
            <Link href="/collections/all/?sort=newest" className={styles.linkLight}>
              {t('home.hero.newest')}
            </Link>
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.headCopy}>
          <p className={styles.eyebrow}>{t('home.lookbook.eyebrow')}</p>
          <h2 className={styles.heading}>{t('home.lookbook.title')}</h2>
        </div>
        <div className={styles.lookbook}>
          <figure className={styles.lookMain}>
            <div className={styles.lookMainPicture}>
              <ThemeImage src="story-nook.webp" alt={t('home.lookbook.nookAlt')} ratio={0.67} sizes="(min-width: 900px) 45vw, 100vw" className={styles.cover} />
            </div>
            <figcaption className={styles.lookCaption}>{t('home.lookbook.nook')}</figcaption>
          </figure>
          <div className={styles.lookSide}>
            <figure className={styles.lookItem}>
              <div className={styles.lookPicture}>
                <ThemeImage src="story-wingback.webp" alt={t('home.lookbook.wingbackAlt')} ratio={1.5} sizes="(min-width: 900px) 40vw, 100vw" className={styles.cover} />
              </div>
              <figcaption className={styles.lookCaption}>{t('home.lookbook.wingback')}</figcaption>
            </figure>
            <div className={styles.lookNote}>
              <p className={styles.lookNoteBody}>{t('home.lookbook.body')}</p>
              <Link href="/about/" className={styles.more}>
                {t('home.lookbook.more')} <Arrow />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* #713: below the lookbook, so an empty answer moves nothing above it. */}
      {collections.length ? (
        <section className={styles.section}>
          <Head eyebrow={t('home.rooms.eyebrow')} title={t('home.rooms.title')} href="/collections/all/" more={t('home.rooms.all')} />
          <ul className={styles.rooms}>
            {collections.map((c) => (
              <li key={c.id} className={styles.room}>
                <Link href={c.href} className={styles.roomLink}>
                  <span className={styles.roomPicture}>{c.image ? <Image image={c.image} alt="" ratio={1.25} sizes="(min-width: 900px) 25vw, 50vw" className={styles.roomImage} /> : null}</span>
                  <span className={styles.roomName}>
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
          {newest.products.length ? <Grid products={newest.products} /> : newest.status === 'loading' ? null : <p className={extras.empty}>{t('home.newest.empty')}</p>}
        </section>
      ) : null}

      <section className={styles.section}>
        <div className={styles.banner}>
          <div className={styles.bannerPicture}>
            <ThemeImage src="banner-dining.webp" alt={t('home.banner.alt')} ratio={1.5} sizes="(min-width: 900px) 60vw, 100vw" className={styles.cover} />
          </div>
          <div className={styles.bannerCopy}>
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
