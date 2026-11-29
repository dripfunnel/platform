import { Link, TextBlocks, useLocation, useStorefront } from '@dripfunnel/storefront-core/theme'
import { Layout } from '../components/Layout'
import { policy } from '../components/styles/policy'
import { shop as styles } from '../components/styles/shop'

const kinds = ['terms', 'privacy', 'shipping', 'returns', 'legal'] as const
type Kind = (typeof kinds)[number]

export const PolicyPage = () => {
  const { t } = useStorefront()
  const { path } = useLocation()
  const kind = kinds.find((k) => path === `/policies/${k}/` || path === `/policies/${k}`)
  const names: Record<Kind, string> = { terms: t('policies.terms.title'), privacy: t('policies.privacy.title'), shipping: t('policies.shipping.title'), returns: t('policies.returns.title'), legal: t('pages.policy.legal') }
  const bodies: Record<Kind, string> = { terms: t('policies.terms.body'), privacy: t('policies.privacy.body'), shipping: t('policies.shipping.body'), returns: t('policies.returns.body'), legal: '' }
  const body = kind ? bodies[kind] : ''
  return (
    <Layout>
      <section className={styles.page}>
        <header className={styles.intro}>
          <p className={styles.eyebrow}>{t('pages.policy.eyebrow')}</p>
          <h1 className={styles.title}>{kind ? names[kind] : t('pages.policy.title')}</h1>
          {body ? null : <p className={styles.lead}>{kind ? t('pages.policy.ask') : t('pages.policy.lead')}</p>}
        </header>
        {body ? <TextBlocks text={body} classes={{ root: policy.article, heading: policy.heading, list: policy.list, paragraph: policy.paragraph }} /> : null}
        <Link href="/contact/" className={styles.secondary}>
          {t('pages.contact.title')}
        </Link>
        <nav className={styles.chips} aria-label={t('pages.policy.eyebrow')}>
          {kinds.map((k) =>
            k === kind ? (
              <span key={k} className={styles.chipOn} aria-current="page">
                {names[k]}
              </span>
            ) : (
              <Link key={k} href={`/policies/${k}/`} className={styles.chipLink}>
                {names[k]}
              </Link>
            ),
          )}
        </nav>
      </section>
    </Layout>
  )
}
