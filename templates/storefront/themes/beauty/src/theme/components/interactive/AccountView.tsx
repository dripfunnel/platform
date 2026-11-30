'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { clsx } from 'clsx'
import { AddressFields, Checkbox, Choices, Form, Link, PhoneField, Price, SubmitButton, TextField, addressDraft, addressLabelMax, navigate, useAccount, useLoadOnScroll, useOrders, useStorefront, type AccountPage, type AddressField, type AddressLabel, type FieldProblem, type OrdersPage, type SavedAddress } from '@dripfunnel/storefront-core/theme'
import { Notice } from '../Notice'
import { OrderPill } from '../OrderPill'
import { Retry } from './Retry'
import { WishlistList } from './WishlistList'
import { shop } from '../styles/shop'
import { account as styles } from '../styles/account'

type Section = 'orders' | 'details' | 'addresses' | 'wishlist'

const pathOf: Record<Section, string> = { orders: '/account/orders/', details: '/account/', addresses: '/account/addresses/', wishlist: '/account/wishlist/' }

/** The account as D1 draws it: "Hello", Sign out, its sections beside the one open; a signed-out shopper is sent to sign in. */
export const AccountView = ({ section }: { section: Section }) => {
  const { t } = useStorefront()
  const page = useAccount()
  const [phoneSaved, setPhoneSaved] = useState(false)
  const here = pathOf[section]
  useEffect(() => setPhoneSaved(false), [section])
  useEffect(() => {
    if (page.status === 'signedOut') navigate(`/sign-in/?next=${here}`, { replace: true })
  }, [page.status, here])

  if (page.status === 'loading' || page.status === 'signedOut') {
    return (
      <section className={shop.page} aria-busy="true">
        <div className={styles.hello}>
          <h1 className={styles.title}>{t('pages.account.title')}</h1>
        </div>
        <div className={styles.account}>
          <div className={styles.nav}>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={shop.skeletonShort} />
            ))}
          </div>
          <div className={styles.card}>
            <span className={shop.skeletonTitle} />
            <span className={shop.skeletonText} />
            <span className={shop.skeletonText} />
          </div>
        </div>
      </section>
    )
  }
  if (page.status === 'error' || !page.account) {
    return (
      <section className={shop.page}>
        <Notice main title={t('shop.account.failed')} lead={t('shop.listing.failedLead')}>
          <Retry label={t('shop.listing.retry')} onRetry={page.retry} />
        </Notice>
      </section>
    )
  }
  const first = page.account.name?.split(' ')[0]
  const tab = (href: string, label: string, on: boolean) => (
    <Link href={href} className={clsx(styles.navItemBase, !(on) && 'text-ink-soft', on && styles.navOn)} {...(on ? { 'aria-current': 'page' as const } : {})}>
      {label}
    </Link>
  )
  return (
    <section className={shop.page}>
      <div className={styles.hello}>
        <h1 className={styles.title}>{first ? t('shop.account.hello', { name: first }) : t('pages.account.title')}</h1>
        <button type="button" className={styles.link} onClick={() => void page.signOut()}>
          {t('shop.account.signOut')}
        </button>
      </div>
      <div className={styles.account}>
        <nav className={styles.nav} aria-label={t('pages.account.title')}>
          {tab(pathOf.details, t('shop.account.details'), section === 'details')}
          {tab(pathOf.addresses, t('pages.account.addresses'), section === 'addresses')}
          {tab(pathOf.orders, t('shop.orders.title'), section === 'orders')}
          {tab(pathOf.wishlist, t('shop.wishlist.title'), section === 'wishlist')}
        </nav>
        <div className={styles.body}>
          {page.error && page.error.of !== 'phone' ? (
            <p className={styles.alert} role="alert">
              {page.error.of === 'details'
                ? t('shop.account.refused.details')
                : page.error.code === 'TOO_MANY'
                  ? t('shop.account.refused.tooManyAddresses')
                  : page.error.code === 'INVALID_INPUT'
                    ? t('shop.account.refused.invalidAddress')
                    : t('shop.account.refused.other')}
            </p>
          ) : null}
          {section === 'orders' ? <Orders /> : section === 'details' ? <Details page={page} phoneSaved={phoneSaved} setPhoneSaved={setPhoneSaved} /> : section === 'wishlist' ? <WishlistList /> : <Addresses page={page} />}
        </div>
      </div>
    </section>
  )
}

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className={styles.card}>
    <h2 className={styles.cardTitle}>{title}</h2>
    {children}
  </div>
)

/** Infinite scroll: the next 20 orders load as the end of the list nears the screen; a page that didn't load offers a retry. */
const MoreOrders = ({ page }: { page: OrdersPage }) => {
  const { t } = useStorefront()
  const end = useLoadOnScroll({ fetchMore: page.loadMore, hasMore: page.more, loadingMore: page.loadingMore, moreFailed: page.loadMoreFailed })
  return (
    <div ref={end} className={shop.more}>
      <p className={shop.srOnly} role="status">
        {t('shop.orders.showing', { count: page.orders.length })}
      </p>
      {page.loadingMore ? (
        <p className={shop.loadingMore} role="status">
          <span className={shop.loadingSpinner} aria-hidden="true" />
          {t('shop.orders.loadingMore')}
        </p>
      ) : null}
      {page.loadMoreFailed ? (
        <>
          <p className={styles.alert} role="alert">
            {t('shop.orders.loadMoreFailed')}
          </p>
          <button type="button" className={shop.secondary} onClick={() => void page.loadMore()}>
            {t('shop.listing.retry')}
          </button>
        </>
      ) : null}
    </div>
  )
}

/** D1's Orders: a row per order, newest first, each opening its page; the next 20 load as the end of the list nears the screen. */
const Orders = () => {
  const { t, locale } = useStorefront()
  const page = useOrders()
  useEffect(() => {
    if (page.status === 'signedOut') navigate(`/sign-in/?next=${pathOf.orders}`, { replace: true })
  }, [page.status])

  if (page.status === 'loading' || page.status === 'signedOut') {
    return (
      <Card title={t('shop.orders.title')}>
        <div aria-busy="true">
          <p className={shop.srOnly}>{t('shop.orders.loading')}</p>
          <ul className={styles.orders}>
            {[0, 1, 2].map((i) => (
              <li key={i} className={styles.orderRow}>
                <span className={shop.skeletonShort} />
                <span className={shop.skeletonShort} />
              </li>
            ))}
          </ul>
        </div>
      </Card>
    )
  }
  if (page.status === 'error') {
    return (
      <Notice title={t('shop.orders.failed')} lead={t('shop.listing.failedLead')}>
        <Retry label={t('shop.listing.retry')} onRetry={page.retry} />
      </Notice>
    )
  }
  if (page.empty) {
    return (
      <Notice title={t('shop.orders.empty')} lead={t('shop.orders.emptyLead')}>
        <Link href="/" className={shop.primary}>
          {t('shop.order.keepShopping')}
        </Link>
      </Notice>
    )
  }
  return (
    <Card title={t('shop.orders.title')}>
      <ul className={styles.orders}>
        {page.orders.map((o) => (
          <li key={o.id}>
            <Link href={`/account/orders/${o.id}/`} className={styles.order}>
              <span className={styles.orderFacts}>
                <b>{o.number}</b>
                <span className={styles.note}>{[o.placedOn, t('shop.orders.items', { count: o.items })].filter(Boolean).join(' · ')}</span>
              </span>
              <span className={styles.orderState}>
                <OrderPill order={o} className={styles.orderPill} />
                <Price money={o.total} includesTax={o.includesTax} locale={locale} t={t} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <MoreOrders page={page} />
    </Card>
  )
}

const Details = ({ page, phoneSaved, setPhoneSaved }: { page: AccountPage; phoneSaved: boolean; setPhoneSaved: (saved: boolean) => void }) => {
  const { t } = useStorefront()
  const account = page.account
  const [name, setName] = useState<string | null>(null)
  if (!account) return null
  return (
    <Card title={t('shop.account.details')}>
      <Form className={styles.form} onSubmit={() => void page.rename(name ?? account.name ?? '').then((ok) => ok && setName(null))}>
        <TextField label={t('shop.account.name')} autoComplete="name" value={name ?? account.name ?? ''} onChange={setName} className={styles.field} />
        <SubmitButton className={shop.secondary} disabled={page.busy || name === null}>
          {t('shop.account.save')}
        </SubmitButton>
      </Form>
      <dl className={styles.facts}>
        <div>
          <dt>{t('shop.checkout.email')}</dt>
          <dd>
            {account.email ?? t('shop.account.none')} {account.email && account.emailVerified ? <span className={styles.pill}>{t('shop.account.verified')}</span> : null}
          </dd>
        </div>
        <MobileNumber page={page} saved={phoneSaved} setSaved={setPhoneSaved} />
      </dl>
      {phoneSaved ? (
        <p className={styles.note} role="status">
          {t('shop.account.phoneSaved')}
        </p>
      ) : null}
    </Card>
  )
}

/** Mobile number as the prototype draws it (Account › Your details), with Add or Change: a number, then the code texted to it, open under it (#1404). */
const MobileNumber = ({ page, saved, setSaved }: { page: AccountPage; saved: boolean; setSaved: (saved: boolean) => void }) => {
  const { t, locale, store } = useStorefront()
  const account = page.account
  const [open, setOpen] = useState(false)
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState<Partial<Record<'to' | 'code', FieldProblem>>>({})
  const trigger = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(false)
  const savedBefore = useRef(saved)
  // Focus follows the shopper: each field takes it as it appears (autoFocus), and Add or Change takes it back when the form closes or the account reloads after a save (WCAG 2.4.3).
  useEffect(() => {
    if (!open && wasOpen.current) trigger.current?.focus()
    wasOpen.current = open
  }, [open])
  useEffect(() => {
    if (savedBefore.current) trigger.current?.focus()
  }, [])
  if (!account) return null
  const problem = (p: FieldProblem | undefined, field?: 'code') => (p === 'required' ? t('shop.checkout.required') : p === 'invalid' ? (field === 'code' ? t('shop.account.codeRule') : t('shop.checkout.invalid')) : null)
  const refusal = (reason: string) =>
    reason === 'CODE_REFUSED' ? t('shop.account.refused.code') : reason === 'RATE_LIMITED' ? t('shop.account.refused.tooMany') : reason === 'METHOD_OFF' ? t('shop.account.refused.methodOff') : reason === 'NETWORK' ? t('shop.account.refused.offline') : t('shop.account.refused.other')
  const refused = page.error?.of === 'phone' ? refusal(page.error.code) : null
  const reset = () => {
    page.cancelPhone()
    setCode('')
    setErrors({})
  }
  const close = () => {
    reset()
    setPhone('')
    setOpen(false)
  }
  const alert = refused ? (
    <p className={styles.alert} role="alert">
      {refused}
    </p>
  ) : null
  return (
    <div>
      <dt>{t('shop.checkout.phone')}</dt>
      <dd>
        <span className={styles.between}>
          <span>
            {account.phone ?? t('shop.account.none')} {account.phone && account.phoneVerified ? <span className={styles.pill}>{t('shop.account.verified')}</span> : null}
          </span>
          {page.phoneAllowed && !open ? (
            <button
              ref={trigger}
              type="button"
              className={styles.link}
              onClick={() => {
                setSaved(false)
                setOpen(true)
              }}
            >
              {account.phone ? t('shop.account.changePhone') : t('shop.account.addPhone')}
            </button>
          ) : null}
        </span>
        {page.phoneAllowed && !open ? <small className={styles.note}>{t('shop.account.phoneUse')}</small> : null}
        {open && page.phoneAllowed ? (
          page.phoneCodeFor ? (
            <Form
              className={styles.form}
              onSubmit={() =>
                void page.confirmPhone(code).then((done) => {
                  setErrors(done ?? {})
                  if (done && Object.keys(done).length === 0) {
                    setSaved(true)
                    close()
                  }
                })
              }
            >
              <p className={styles.note}>{t('shop.account.codeSent', { to: page.phoneCodeFor })}</p>
              <TextField label={t('shop.account.code')} inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onChange={setCode} error={problem(errors.code, 'code')} className={styles.field} />
              {alert}
              <div className={styles.row}>
                <SubmitButton className={shop.primary} disabled={page.busy}>
                  {t('shop.account.savePhone')}
                </SubmitButton>
                <button type="button" className={styles.link} onClick={reset}>
                  {t('shop.account.anotherNumber')}
                </button>
              </div>
            </Form>
          ) : (
            <Form className={styles.form} onSubmit={() => void page.sendPhoneCode(phone).then((sent) => setErrors(sent ?? {}))}>
              <PhoneField label={t('shop.checkout.phone')} codeLabel={t('shop.checkout.countryCode')} country={store.address?.country ?? ''} locale={locale} autoFocus value={phone} onChange={setPhone} hint={t('shop.account.phoneTextHint')} error={problem(errors.to)} className={styles.field} groupClassName={styles.phone} />
              {alert}
              <div className={styles.row}>
                <SubmitButton className={shop.primary} disabled={page.busy}>
                  {page.busy ? t('shop.account.sending') : t('shop.account.sendCode')}
                </SubmitButton>
                <button type="button" className={styles.link} onClick={close}>
                  {t('shop.account.cancel')}
                </button>
              </div>
            </Form>
          )
        ) : null}
      </dd>
    </div>
  )
}

const Addresses = ({ page }: { page: AccountPage }) => {
  const { t, locale } = useStorefront()
  const [draft, setDraft] = useState<ReturnType<typeof addressDraft> | null>(null)
  const [isDefault, setIsDefault] = useState(false)
  const [kind, setKind] = useState<AddressLabel['kind']>('home')
  const [labelName, setLabelName] = useState('')
  const [errors, setErrors] = useState<Partial<Record<AddressField | 'label', FieldProblem>>>({})
  const addresses = page.account?.addresses ?? []
  const line = (a: SavedAddress) => [a.name, a.line1, a.line2, a.city, a.region, a.postalCode, a.country].filter(Boolean).join(', ')
  const kinds = { home: t('shop.account.labelHome'), work: t('shop.account.labelWork'), other: t('shop.account.labelOther') }
  const close = () => {
    setDraft(null)
    setErrors({})
    setKind('home')
    setLabelName('')
  }
  return (
    <Card title={t('pages.account.addresses')}>
      {addresses.length === 0 && !draft ? <p className={styles.note}>{t('shop.account.noAddresses')}</p> : null}
      <ul className={styles.addresses}>
        {addresses.map((a) => (
          <li key={a.id} className={styles.address}>
            {a.label ? <p className={styles.addressLabel}>{(a.label.kind === 'other' && a.label.name) || kinds[a.label.kind]}</p> : null}
            <p className={styles.addressLine}>
              {line(a)} {a.isDefault ? <span className={styles.pill}>{t('shop.account.default')}</span> : null}
            </p>
            <div className={styles.row}>
              {!a.isDefault ? (
                <button type="button" className={styles.link} disabled={page.busy} onClick={() => void page.makeDefault(a.id)}>
                  {t('shop.account.makeDefault')}
                </button>
              ) : null}
              <button type="button" className={styles.link} disabled={page.busy} aria-label={t('shop.account.removeAddress', { address: line(a) })} onClick={() => void page.removeAddress(a.id)}>
                {t('shop.cart.remove')}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {draft ? (
        <Form
          className={styles.form}
          label={t('shop.account.newAddress')}
          onSubmit={() =>
            void page.saveAddress({ id: null, address: draft, isDefault, label: { kind, name: kind === 'other' ? labelName.trim() || null : null } }).then((problems) => {
              if (problems) setErrors(problems)
              if (problems && Object.keys(problems).length === 0) close()
            })
          }
        >
          <AddressFields value={draft} onChange={setDraft} countries={page.countries} errors={errors} t={t} locale={locale} className={styles.fields} fieldClassName={styles.field} phoneClassName={styles.phone} />
          <Choices
            legend={t('shop.account.saveAs')}
            value={kind}
            className={styles.labels}
            optionClassName={styles.labelChoice}
            chosenClassName={styles.labelChosen}
            onChange={setKind}
            options={(['home', 'work', 'other'] as const).map((k) => ({ value: k, content: <span>{kinds[k]}</span> }))}
          />
          {kind === 'other' ? (
            <TextField
              label={t('shop.account.labelName')}
              note={t('shop.account.optional')}
              value={labelName}
              onChange={setLabelName}
              maxLength={addressLabelMax}
              error={errors.label ? t('shop.account.labelTooLong', { count: addressLabelMax }) : undefined}
              className={styles.field}
            />
          ) : null}
          <Checkbox checked={isDefault} onChange={setIsDefault} className={styles.check}>
            {t('shop.account.makeDefault')}
          </Checkbox>
          <div className={styles.row}>
            <SubmitButton className={shop.primary} disabled={page.busy}>
              {t('shop.account.saveAddress')}
            </SubmitButton>
            <button type="button" className={shop.secondary} onClick={close}>
              {t('shop.account.cancel')}
            </button>
          </div>
        </Form>
      ) : (
        <button type="button" className={shop.secondary} onClick={() => setDraft(addressDraft(null, page.countries[0] ?? ''))}>
          {t('shop.account.addAddress')}
        </button>
      )}
    </Card>
  )
}
