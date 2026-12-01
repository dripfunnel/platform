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

const styled = [
  { key: 'bag', src: 'story-bag.webp' },
  { key: 'scarf', src: 'story-scarf.webp' },
  { key: 'hat', src: 'story-hat.webp' },
] as const

export const HomePage = () => {
  const { store, t } = useStorefront()
  const { collections } = useCollections({ first: 4 })
  const newest = useProducts({ sort: 'newest', first: 8 })
  const picks = useProducts({ sort: 'best-selling', first: 4 })

  return (
    <Layout>
      <section className={styles.hero}>
        <div className={styles.heroPictures}>
          <div className={styles.heroPicture}>
            <ThemeImage src="hero-shades.webp" alt={t('home.hero.alt')} ratio={0.8} sizes="(min-width: 900px) 45vw, 100vw" className={styles.cover} />
          </div>
          <div className={styles.heroInset}>
            <ThemeImage src="story-hat.webp" alt={t('home.hero.insetAlt')} ratio={1} sizes="(min-width: 900px) 18vw, 40vw" className={styles.cover} />
          </div>
        </div>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>{t('home.hero.eyebrow')}</p>
          <h1 className={styles.heroTitle}>
            {t('home.hero.title')} <em className={styles.accent}>{t('home.hero.accent')}</em>
          </h1>
          <p className={styles.lead}>{store.description ?? t('home.hero.lead')}</p>
          <div className={styles.actions}>
            <Link href="/collections/all/" className={styles.buttonDark}>
              {t('home.hero.shop')}
            </Link>
            <Link href="/collections/all/?sort=newest" className={styles.buttonOutline}>
              {t('home.hero.newest')}
            </Link>
          </div>
        </div>
      </section>

      {/* #713: nothing above the styled-with story while loading, so an empty answer moves nothing. */}
      {collections.length ? (
        <section className={styles.section}>
          <Head eyebrow={t('home.collections.eyebrow')} title={t('home.collections.title')} href="/collections/all/" more={t('home.collections.all')} />
          <ul className={styles.collections}>
            {collections.map((c, i) => (
              <li key={c.id} className={styles.collection}>
                <Link href={c.href} className={styles.collectionLink}>
                  <span className={styles.collectionPicture}>{c.image ? <Image image={c.image} alt="" ratio={0.8} sizes="(min-width: 900px) 25vw, 50vw" className={styles.collectionImage} /> : null}</span>
                  <span className={styles.collectionRow}>
                    <span className={styles.collectionNumber} aria-hidden="true">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className={styles.collectionName}>{c.name}</span>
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

      <section className={styles.styledBand}>
        <div className={styles.styledInner}>
          <div className={styles.headCopy}>
            <p className={styles.eyebrow}>{t('home.styled.eyebrow')}</p>
            <h2 className={styles.heading}>{t('home.styled.title')}</h2>
          </div>
          <ul className={styles.styled}>
            {styled.map((s) => (
              <li key={s.key} className={styles.styledItem}>
                <div className={styles.styledPicture}>
                  <ThemeImage src={s.src} alt={t(`home.styled.${s.key}.alt`)} ratio={1.5} sizes="(min-width: 900px) 33vw, 100vw" className={styles.cover} />
                </div>
                <h3 className={styles.styledTitle}>{t(`home.styled.${s.key}.title`)}</h3>
                <p className={styles.styledBody}>{t(`home.styled.${s.key}.body`)}</p>
              </li>
            ))}
          </ul>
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
          <div className={styles.bannerCopy}>
            <h2 className={styles.bannerTitle}>
              {t('home.banner.title')} <em className={styles.accent}>{t('home.banner.accent')}</em>
            </h2>
            <p className={styles.bannerBody}>{t('home.banner.body')}</p>
            <Link href="/collections/all/" className={styles.buttonDark}>
              {t('home.banner.action')}
            </Link>
          </div>
          <div className={styles.bannerPicture}>
            <ThemeImage src="banner-trunk.webp" alt={t('home.banner.alt')} ratio={1.5} sizes="(min-width: 900px) 50vw, 100vw" className={styles.cover} />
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
          <Link href="/register/" className={styles.buttonLight}>
            {t('home.signup.action')}
          </Link>
        </div>
      </section>
      <HomeExtras collections={collections} />
    </Layout>
  )
}
