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

const Head = ({ label, title, href, more }: { label: string; title: string; href: string; more: string }) => (
  <div className={styles.head}>
    <div className={styles.headCopy}>
      <p className={styles.label}>{label}</p>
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

const notes = [
  { key: 'rose', src: 'note-rose.webp' },
  { key: 'iris', src: 'note-iris.webp' },
  { key: 'jasmine', src: 'note-jasmine.webp' },
] as const

export const HomePage = () => {
  const { store, t } = useStorefront()
  const { collections } = useCollections({ first: 6 })
  const newest = useProducts({ sort: 'newest', first: 8 })
  const picks = useProducts({ sort: 'best-selling', first: 4 })

  return (
    <Layout>
      <section className={styles.hero}>
        <div className={styles.heroPicture}>
          <ThemeImage src="hero-bottles.webp" alt={t('home.hero.alt')} ratio={1.5} sizes="100vw" className={styles.cover} />
        </div>
        <div className={styles.heroShade} />
        <div className={styles.heroCopy}>
          <p className={styles.heroLabel}>{t('home.hero.label')}</p>
          <h1 className={styles.heroTitle}>
            {t('home.hero.title')} <em className={styles.heroAccent}>{t('home.hero.accent')}</em>
          </h1>
          <p className={styles.heroLead}>{store.description ?? t('home.hero.lead')}</p>
          <div className={styles.actions}>
            <Link href="/collections/all/" className={styles.buttonLight}>
              {t('home.hero.shop')}
            </Link>
            <Link href="/collections/all/?sort=newest" className={styles.buttonGhost}>
              {t('home.hero.newest')}
            </Link>
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.headCopy}>
          <p className={styles.label}>{t('home.notes.label')}</p>
          <h2 className={styles.heading}>{t('home.notes.title')}</h2>
        </div>
        <ul className={styles.notes}>
          {notes.map((n, i) => (
            <li key={n.key} className={styles.note}>
              <div className={styles.notePicture}>
                <ThemeImage src={n.src} alt={t(`home.notes.${n.key}.alt`)} ratio={0.75} sizes="(min-width: 900px) 30vw, 90vw" className={styles.noteImage} />
              </div>
              <p className={styles.noteLabel}>
                {t('home.notes.number')} {String(i + 1).padStart(2, '0')}
              </p>
              <h3 className={styles.noteTitle}>{t(`home.notes.${n.key}.title`)}</h3>
              <p className={styles.noteBody}>{t(`home.notes.${n.key}.body`)}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* #713: below the notes, so an empty answer moves nothing above it. */}
      {collections.length ? (
        <section className={styles.section}>
          <Head label={t('home.index.label')} title={t('home.index.title')} href="/collections/all/" more={t('home.index.all')} />
          <ul className={styles.index}>
            {collections.map((c, i) => (
              <li key={c.id} className={styles.indexItem}>
                <Link href={c.href} className={styles.indexLink}>
                  <span className={styles.indexNumber} aria-hidden="true">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className={styles.indexName}>{c.name}</span>
                  <span className={styles.indexPicture}>{c.image ? <Image image={c.image} alt="" ratio={1} sizes="96px" className={styles.cover} /> : null}</span>
                  <Arrow />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {newest.status !== 'error' ? (
        <section className={styles.section}>
          <Head label={t('home.newest.label')} title={t('home.newest.title')} href="/collections/all/?sort=newest" more={t('home.newest.all')} />
          {newest.products.length ? <Grid products={newest.products} /> : newest.status === 'loading' ? null : <p className={extras.empty}>{t('home.newest.empty')}</p>}
        </section>
      ) : null}

      <section className={styles.noir}>
        <div className={styles.noirInner}>
          <div className={styles.noirPicture}>
            <ThemeImage src="banner-rose.webp" alt={t('home.banner.alt')} ratio={1.5} sizes="(min-width: 900px) 50vw, 100vw" className={styles.cover} />
          </div>
          <div className={styles.noirCopy}>
            <p className={styles.heroLabel}>{t('home.banner.label')}</p>
            <h2 className={styles.noirTitle}>{t('home.banner.title')}</h2>
            <p className={styles.noirBody}>{t('home.banner.body')}</p>
            <Link href="/about/" className={styles.buttonGhost}>
              {t('home.banner.action')}
            </Link>
          </div>
        </div>
      </section>

      {picks.status === 'loading' || picks.products.length ? (
        <section className={styles.section}>
          <Head label={t('home.picks.label')} title={t('home.picks.title')} href="/collections/all/" more={t('home.picks.all')} />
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
          <p className={styles.label}>{t('home.signup.label')}</p>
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
