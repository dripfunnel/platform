import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import type { Order } from '../../api/order'
import type { ApiMoney } from '../../api/orders'
import { harnessSearch } from '../../harness'
import { fill, messages } from '../../messages'
import { copyText } from '../offers/copyText'
import { addressText, methodText, transactionIdOf } from './orderDetail'
import { moneyText, type OrdersAccess } from './orderView'

const words = messages.orders.detail

const some = (m: ApiMoney | null): m is ApiMoney => m !== null && Number(m.amount) > 0

/** The provider's id for the payment, with a Copy that says what happened (a page without a clipboard says so). */
const TransactionId = ({ id }: { id: string }) => {
  const [copied, setCopied] = useState<boolean | null>(null)
  return (
    <>
      <span className="df-order-txn">{id}</span>
      <button type="button" className="df-order-copy" aria-live="polite" onClick={() => void copyText(id).then(setCopied)}>
        {copied === null ? words.totals.copy : copied ? words.totals.copied : words.totals.copyFailed}
      </button>
    </>
  )
}

/** The order's money as the API worked it out: items, discount, delivery, tax, duties, total and what went back. */
const Totals = ({ order }: { order: Order }) => {
  const rows: { key: string; label: string; value: string; strong?: boolean; refund?: boolean; copy?: boolean }[] = []
  if (order.subtotal) rows.push({ key: 'items', label: words.totals.items, value: moneyText(order.subtotal) })
  if (some(order.discount)) rows.push({ key: 'discount', label: words.totals.discount, value: fill(words.totals.less, { amount: moneyText(order.discount) }) })
  if (order.shipping) rows.push({ key: 'delivery', label: words.totals.delivery, value: some(order.shipping) ? moneyText(order.shipping) : words.totals.free })
  if (order.tax && !order.taxInclusive) rows.push({ key: 'tax', label: words.totals.tax, value: moneyText(order.tax) })
  if (some(order.duties)) rows.push({ key: 'duties', label: words.totals.duties, value: moneyText(order.duties) })
  if (order.total) rows.push({ key: 'total', label: order.tax && order.taxInclusive ? fill(words.totals.totalInclusiveTax, { amount: moneyText(order.tax) }) : words.totals.total, value: moneyText(order.total), strong: true })
  if (some(order.refunded)) rows.push({ key: 'refunded', label: words.totals.refunded, value: fill(words.totals.less, { amount: moneyText(order.refunded) }), refund: true })
  rows.push({ key: 'method', label: words.totals.paidWith, value: methodText(order.paymentMethod) })
  const transactionId = transactionIdOf(order)
  if (transactionId) rows.push({ key: 'transaction', label: words.totals.transactionId, value: transactionId, copy: true })
  return (
    <section className="df-order-card df-order-side" aria-labelledby="df-order-totals">
      <h2 id="df-order-totals">{words.totals.title}</h2>
      <dl className="df-order-totals">
        {rows.map((r) => (
          <div key={r.key} className={r.strong ? 'df-order-total df-order-total--strong' : r.refund ? 'df-order-total df-order-total--refund' : 'df-order-total'}>
            <dt>{r.label}</dt>
            <dd>{r.copy ? <TransactionId id={r.value} /> : r.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

const Customer = ({ order, contact, open }: { order: Order; contact: boolean; open: boolean }) => (
  <section className="df-order-card df-order-side" aria-labelledby="df-order-customer">
    <h2 id="df-order-customer">{words.customer.title}</h2>
    {open && order.customerId ? (
      <Link className="df-order-customer-name df-order-customer-link" to="/customers" search={(prev) => ({ ...harnessSearch(prev, prev['state'] ? 'list' : undefined), customer: order.customerId ?? undefined })}>
        {order.customerName ?? words.customer.guest}
      </Link>
    ) : (
      <span className="df-order-customer-name">{order.customerName ?? words.customer.guest}</span>
    )}
    {contact && (order.email || order.phone) && (
      <span className="df-order-text2">
        {order.email}
        {order.email && order.phone && <br />}
        {order.phone}
      </span>
    )}
    {order.shippingOption === 'pickup' ? (
      <span className="df-order-text2">{words.customer.pickup}</span>
    ) : (
      order.shippingAddress && (
        <span className="df-order-text2 df-order-address">
          <strong>{words.customer.deliverTo}</strong>
          <span>{addressText(order.shippingAddress, order.customerName)}</span>
        </span>
      )
    )}
    {order.marketName && <span className="df-order-sub">{fill(words.customer.market, { market: order.marketName })}</span>}
    {order.shopperNote && (
      <span className="df-order-text2">
        <strong>{words.customer.shopperNote}</strong>
        <br />
        {order.shopperNote}
      </span>
    )}
  </section>
)

/** The right column: payment and the shopper for the merchant side; for a supplier, where its items go. */
export const OrderSide = ({ order, access, store, openCustomer }: { order: Order; access: OrdersAccess; store: string; openCustomer: boolean }) => {
  if (access.supplier) {
    const toShopper = order.parts.some((p) => p.shippingMode === 'to-shopper')
    if (toShopper) return <Customer order={order} contact={false} open={false} />
    return (
      <section className="df-order-card df-order-side" aria-labelledby="df-order-send-to">
        <h2 id="df-order-send-to">{words.sendTo.title}</h2>
        <span className="df-order-customer-name">{store}</span>
        <span className="df-order-sub">{fill(words.sendTo.body, { store })}</span>
      </section>
    )
  }
  return (
    <>
      {access.money && <Totals order={order} />}
      <Customer order={order} contact open={openCustomer} />
    </>
  )
}
