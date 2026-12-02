import { FaqList, Link, useStorefront } from '@dripfunnel/storefront-core/theme'
import { Layout } from '../components/Layout'
import { faq as styles } from '../components/styles/faq'
import { page } from '../components/styles/page'

export const FaqPage = () => {
  const { store, t } = useStorefront()
  return (
    <Layout>
      <section className={page.page}>
        <h1 className={page.title}>{t('faq.title')}</h1>
      </section>
      <div className={styles.page}>
        <FaqList
          text={t('faq.body')}
          marker={
            <svg className={styles.chevron} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M6 9l6 6 6-6" />
            </svg>
          }
          classes={{ root: styles.groups, groupTitle: styles.groupTitle, items: styles.items, item: styles.item, question: styles.question, answer: styles.answer, line: styles.line, link: styles.link }}
        />
        <section className={styles.more}>
          <h2 className={styles.moreTitle}>{t('faq.more.title')}</h2>
          <p className={styles.moreLead}>{t('faq.more.lead')}</p>
          {store.contactPhone || store.contactEmail ? (
            <ul className={styles.contacts}>
              {store.contactPhone ? <li>{store.contactPhone}</li> : null}
              {store.contactEmail ? <li>{store.contactEmail}</li> : null}
            </ul>
          ) : (
            <Link href="/contact/" className={styles.link}>
              {t('pages.contact.title')}
            </Link>
          )}
        </section>
      </div>
    </Layout>
  )
}
