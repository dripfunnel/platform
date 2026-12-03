// States (?state=): loading, empty, error, readonly, denied. Without one the screen shows the API's catalogue.
import { ClickableRow, EmptyState, ErrorState, ListHeader, LoadingState, PermissionDenied, ReadOnlyNotice, RowMenu, StatusPill, tabKeyHandler } from '@dripfunnel/shared/ui'
import '@dripfunnel/shared/ui/list.css'
import { Link } from '@tanstack/react-router'
import { useId, useRef, useState } from 'react'
import type { Me } from '../../api/me'
import type { PlanPermission, PlanRow, PlansPage, PlanStatus } from '../../api/plans'
import { fill, formatAmount, formatCount, messages } from '../../messages'
import { PlanStatusPill } from './planLook'
import type { PlansState } from './plansHarness'
import './plans.css'

const words = messages.plans
const screen = messages.screens.plans

export interface PlansProps {
  me: Me
  page: PlansPage
  forced: PlansState | null
  busy: boolean
  onMakeDefault: (plan: PlanRow) => void
  onReload: () => void
}

const NewPlan = ({ permission, label = words.newPlan }: { permission: PlanPermission; label?: string }) =>
  permission.allowed ? (
    <Link to="/plans/$planId" params={{ planId: 'new' }} className="df-button df-button--primary">
      {label}
    </Link>
  ) : (
    <PermissionDenied actionLabel={label} reason={words.refused[permission.reason]} />
  )

const Header = ({ action }: { action?: React.ReactNode }) => <ListHeader title={screen.title} sub={screen.lede} action={action} />

export const PlansLoading = () => (
  <div className="df-page df-list">
    <Header />
    <LoadingState label={words.loading} rows={4} />
  </div>
)

export const PlansError = ({ onRetry }: { onRetry: () => void }) => (
  <div className="df-page df-list">
    <Header />
    <ErrorState title={words.error.title} body={words.error.body} retry={{ label: words.error.retry, onRetry }} />
  </div>
)

// The header's New plan already says why a role can't; a row offers Make default only to one that can.
const Row = ({ plan, canMakeDefault, busy, onMakeDefault }: { plan: PlanRow; canMakeDefault: boolean; busy: boolean; onMakeDefault: (plan: PlanRow) => void }) => (
  <ClickableRow>
    <th scope="row">
      <div className="df-stack">
        <span className="df-plans-name">
          <Link to="/plans/$planId" params={{ planId: plan.id }} className="df-row-title">
            {plan.name}
          </Link>
          {plan.isDefault && <StatusPill tone="info" icon="ok" label={words.default} />}
        </span>
        <span className="df-muted">{plan.description}</span>
      </div>
    </th>
    <td>
      <div className="df-stack">
        {plan.prices.map((price) => (
          <span key={price.currency}>
            {price.monthly && price.yearly
              ? fill(words.priceLine, { monthly: formatAmount(price.monthly), yearly: formatAmount(price.yearly) })
              : price.monthly
                ? fill(words.monthlyOnly, { monthly: formatAmount(price.monthly) })
                : `${price.currency} · ${words.unpriced}`}
          </span>
        ))}
        {plan.prices[0]?.fee && <span className="df-muted">{fill(words.feeLine, { fee: formatAmount(plan.prices[0].fee) })}</span>}
      </div>
    </td>
    <td>{plan.trialDays === 0 ? words.noTrial : fill(words.trialDays, { count: formatCount(plan.trialDays) })}</td>
    <td className="df-number">
      <Link to="/stores" search={{ plan: plan.id }} className="df-row-link" aria-label={fill(words.storesLabel, { count: formatCount(plan.stores), plan: plan.name })}>
        {formatCount(plan.stores)}
      </Link>
    </td>
    <td>
      <div className="df-plans-status">
        <PlanStatusPill status={plan.status} />
        {canMakeDefault && plan.status === 'live' && !plan.isDefault && (
          <RowMenu label={fill(words.moreActionsFor, { plan: plan.name })}>
            {(close) => (
              <button
                type="button"
                role="menuitem"
                disabled={busy}
                aria-label={fill(words.makeDefaultLabel, { plan: plan.name })}
                onClick={() => {
                  close()
                  onMakeDefault(plan)
                }}
              >
                {words.makeDefault}
              </button>
            )}
          </RowMenu>
        )}
      </div>
    </td>
  </ClickableRow>
)

const tabs: readonly PlanStatus[] = ['live', 'draft', 'retired']

// Local state, not ?tab=: /plans always opens on Live (#1880), so DetailTabs' links don't fit.
const StatusTabs = ({ id, items, current, onSelect }: { id: string; items: readonly PlanRow[]; current: PlanStatus; onSelect: (tab: PlanStatus) => void }) => {
  const refs = useRef<Partial<Record<PlanStatus, HTMLButtonElement | null>>>({})
  return (
    <div className="df-plans-tabs" role="tablist" aria-label={words.tabs.label} onKeyDown={tabKeyHandler(tabs, current, onSelect, (next) => refs.current[next]?.focus())}>
      {tabs.map((tab) => (
        <button
          key={tab}
          ref={(button) => {
            refs.current[tab] = button
          }}
          type="button"
          role="tab"
          id={`${id}-${tab}`}
          aria-selected={tab === current}
          aria-controls={`${id}-panel`}
          tabIndex={tab === current ? 0 : -1}
          onClick={() => onSelect(tab)}
        >
          {fill(words.tabs.tab, { status: words.statuses[tab], count: formatCount(items.filter((plan) => plan.status === tab).length) })}
        </button>
      ))}
    </div>
  )
}

export const Plans = ({ me, page, forced, busy, onMakeDefault, onReload }: PlansProps) => {
  const tabsId = useId()
  const [tab, setTab] = useState<PlanStatus>('live')
  const shown = page.items.filter((plan) => plan.status === tab)
  if (forced === 'loading') return <PlansLoading />
  if (forced === 'error') return <PlansError onRetry={onReload} />
  if (forced === 'empty' || page.items.length === 0) {
    return (
      <div className="df-page df-list">
        <Header />
        <EmptyState title={words.empty.title} body={words.empty.body} action={<NewPlan permission={page.actions.create} label={words.empty.action} />} />
      </div>
    )
  }
  return (
    <div className="df-page df-list">
      {(me.role === 'partner-read-only' || forced === 'readonly') && <ReadOnlyNotice title={messages.states.readonly.title} body={messages.states.readonly.body} />}
      <Header action={<NewPlan permission={page.actions.create} />} />
      <p className="df-muted">{fill(words.note, { who: page.chargedBy })}</p>
      <StatusTabs id={tabsId} items={page.items} current={tab} onSelect={setTab} />
      <div role="tabpanel" id={`${tabsId}-panel`} aria-labelledby={`${tabsId}-${tab}`}>
        {shown.length === 0 ? (
          <p className="df-muted">{words.tabs.empty[tab]}</p>
        ) : (
          <div className="df-table-scroll" role="region" aria-label={words.tableLabel} tabIndex={0}>
            <table className="df-table df-plans-table">
              <thead>
                <tr>
                  {Object.values(words.columns).map((column) => (
                    <th key={column} scope="col">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((plan) => (
                  <Row key={plan.id} plan={plan} canMakeDefault={page.actions.makeDefault.allowed && forced !== 'readonly'} busy={busy} onMakeDefault={onMakeDefault} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
