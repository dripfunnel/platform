import { ConfirmDialog, copyText, ErrorState, LoadingState, StatusPill } from '@dripfunnel/shared/ui'
import { useEffect, useId, useState } from 'react'
import type { GatewayAccount as Account, GatewayMode, GatewayRefusal, GatewayResult } from '../../api/razorpay'
import { fill, formatDate, messages } from '../../messages'

// Billing's account sections for the partner's own Razorpay (#1744) and Stripe (#1943): live and test keys, the webhook
// address, and nothing ever shown back but a key's hint (designs/DF Platform Prototype, Billing › Razorpay account).

type Words = Omit<typeof messages.billing.razorpay, 'fields'>

export interface GatewayConfig<K extends string> {
  id: string
  words: Words & { fields: Record<K, string> }
  /** Each field the keys need, in order; a secret one is typed as a password. */
  fields: readonly { name: K; secret: boolean; placeholder?: (mode: GatewayMode) => string }[]
  valid: (mode: GatewayMode, keys: Record<K, string>) => boolean
  load: () => Promise<Account>
  connect: (mode: GatewayMode, keys: Record<K, string>) => Promise<GatewayResult>
  disconnect: (mode: GatewayMode) => Promise<GatewayResult>
}

type Loaded = { state: 'loading' } | { state: 'error' } | { state: 'ready'; account: Account }
type Open = { kind: 'connect' | 'disconnect'; mode: GatewayMode } | null

const ConnectDialog = <K extends string>({ config, mode, onDone, onCancel }: { config: GatewayConfig<K>; mode: GatewayMode; onDone: () => void; onCancel: () => void }) => {
  const id = useId()
  const words = config.words
  const [keys, setKeys] = useState(() => Object.fromEntries(config.fields.map((f) => [f.name, ''])) as Record<K, string>)
  const [error, setError] = useState<string | null>(null)
  const trimmed = Object.fromEntries(config.fields.map((f) => [f.name, keys[f.name].trim()])) as Record<K, string>
  const valid = config.valid(mode, trimmed)
  const save = () => {
    setError(null)
    config.connect(mode, trimmed).then(
      (r) => (r.ok ? onDone() : setError(words.refusals[r.reason])),
      () => setError(words.failed),
    )
  }
  return (
    <ConfirmDialog
      open
      title={words.connectTitle[mode]}
      target=""
      consequence={words.connectBody[mode]}
      confirmLabel={words.connectCta}
      cancelLabel={words.cancel}
      blocked={valid ? null : fill(words.incomplete, { mode })}
      error={error}
      onConfirm={save}
      onCancel={onCancel}
    >
      {config.fields.map((f) => (
        <div key={f.name} className="df-field">
          <label htmlFor={`${id}-${f.name}`}>{words.fields[f.name]}</label>
          <input
            id={`${id}-${f.name}`}
            type={f.secret ? 'password' : 'text'}
            autoComplete="off"
            spellCheck={false}
            maxLength={260}
            placeholder={f.placeholder?.(mode)}
            value={keys[f.name]}
            onChange={(event) => setKeys({ ...keys, [f.name]: event.target.value })}
          />
        </div>
      ))}
    </ConfirmDialog>
  )
}

export interface GatewayAccountProps {
  /** Owner and Finance; everyone else sees the account and changes nothing. */
  mayChange: boolean
  onToast: (message: string) => void
}

export const GatewayAccount = <K extends string>({ config, mayChange, onToast }: GatewayAccountProps & { config: GatewayConfig<K> }) => {
  const words = config.words
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [open, setOpen] = useState<Open>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let current = true
    config.load().then(
      (account) => current && setLoaded({ state: 'ready', account }),
      () => current && setLoaded({ state: 'error' }),
    )
    return () => {
      current = false
    }
  }, [attempt, config])
  const reload = () => setAttempt((n) => n + 1)
  const done = (message: string) => {
    setOpen(null)
    setError(null)
    onToast(message)
    reload()
  }
  const refused = (reason: GatewayRefusal) => setError(words.refusals[reason])
  const headingId = `billing-${config.id}`

  return (
    <section className={`df-panel df-panel--wide df-billing-razorpay df-billing-${config.id}`} aria-labelledby={headingId}>
      <div className="df-stack">
        <h2 id={headingId}>{words.title}</h2>
        <span className="df-muted">{words.lede}</span>
      </div>
      {loaded.state === 'loading' && <LoadingState label={words.loading} rows={2} />}
      {loaded.state === 'error' && <ErrorState title={words.error} body={words.errorBody} retry={{ label: words.retry, onRetry: reload }} />}
      {loaded.state === 'ready' && (
        <>
          <ul className="df-billing-modes-list">
            {loaded.account.modes.map((m) => (
              <li key={m.mode}>
                <span className="df-stack">
                  <strong>{words.modes[m.mode].label}</strong>
                  <span className="df-muted">{words.modes[m.mode].body}</span>
                  {m.connected && m.keyHint && (
                    <span>
                      <code>{m.keyHint}</code>
                      {m.checkedAt && ` · ${fill(words.checked, { date: formatDate(m.checkedAt) })}`}
                    </span>
                  )}
                </span>
                <StatusPill tone={m.connected ? 'success' : 'neutral'} icon={m.connected ? 'ok' : 'clock'} label={m.connected ? words.connected : words.notConnected} />
                {mayChange && !m.connected && (
                  <button type="button" className="df-button df-button--primary" onClick={() => setOpen({ kind: 'connect', mode: m.mode })}>
                    {words.connect}
                  </button>
                )}
                {mayChange && m.connected && (
                  <button type="button" className="df-button" onClick={() => setOpen({ kind: 'disconnect', mode: m.mode })}>
                    {words.disconnect}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="df-stack df-billing-webhook">
            <strong>{words.webhook}</strong>
            <span className="df-muted">{words.webhookHint}</span>
            <span className="df-billing-webhook-row">
              <code>{loaded.account.webhookUrl}</code>
              <button type="button" className="df-button" onClick={() => void copyText(loaded.account.webhookUrl).then((ok) => onToast(ok ? words.copied : words.copyFailed))}>
                {words.copy}
              </button>
            </span>
          </div>
          {!mayChange && <p className="df-muted">{words.ownersAndFinance}</p>}
        </>
      )}
      {open?.kind === 'connect' && <ConnectDialog config={config} mode={open.mode} onDone={() => done(fill(words.connectedToast, { mode: words.modes[open.mode].label }))} onCancel={() => setOpen(null)} />}
      {open?.kind === 'disconnect' && (
        <ConfirmDialog
          open
          danger
          title={fill(words.disconnectTitle, { mode: words.modes[open.mode].label })}
          target=""
          consequence={words.disconnectBody[open.mode]}
          confirmLabel={words.disconnect}
          cancelLabel={words.cancel}
          error={error}
          onConfirm={() =>
            config.disconnect(open.mode).then(
              (r) => (r.ok ? done(fill(words.disconnectedToast, { mode: words.modes[open.mode].label })) : refused(r.reason)),
              () => setError(words.failed),
            )
          }
          onCancel={() => {
            setOpen(null)
            setError(null)
          }}
        />
      )}
    </section>
  )
}
