import { ConfirmDialog, Icon } from '@dripfunnel/shared/ui'
import { useEffect, useRef, useState } from 'react'
import { copyProductQuestions, searchProductsWithQuestions, uploadPhoto, type CopiedQuestions } from '../../api/productEditor'
import { fill, formatCount, messages, plural } from '../../messages'
import { AssetImage } from '../common/AssetImage'
import type { Draft } from '../common/productDraft'
import { maxOptions, newOption, newPrice, optionProblems, type CustomiseDisplay, type CustomiseDraft, type OptionDraft, type OptionProblem, type PriceDraft } from '../common/productQuestions'
import type { Update } from './EditorCards'
import { Section } from './EditorSections'

// Customisation (CATALOG-DESIGN §6 U; #1827): where the shop shows it, the options with their prices and photos, and the note.
// No prototype draws it (decided on #1367): §6 U decides its layout, states and words.

const words = messages.editor.questions

interface Props {
  draft: Draft
  update: Update
  disabled: boolean
  currency: string
  /** The store's manual currencies, each with its own amount box (U7). */
  manual: readonly string[]
  /** The live versions by their key, as `versionKey` names them, with what the person reads. */
  versions: readonly { key: string; label: string }[]
  /** Copy needs the product saved with nothing unsaved (U12). */
  copy: { productId: string; revision: number; dirty: boolean; onCopied: (copied: CopiedQuestions) => void } | null
}

const problemText = (p: OptionProblem, currency: string, percent: boolean) =>
  ({ label: words.optionLabelRequired, duplicate: words.optionDuplicate, price: percent ? words.percentWrong : fill(words.priceWrong, { currency }) })[p.field]

const Problem = ({ problems, field, option, currency, percent = false }: { problems: readonly OptionProblem[]; field: OptionProblem['field']; option: string; currency: string; percent?: boolean }) => {
  const found = problems.find((p) => p.field === field && p.option === option)
  return found ? (
    <p className="df-editor-problem" role="alert">
      {problemText(found, currency, percent)}
    </p>
  ) : null
}

/** U7: Free and "Add a price", then the amount, when it applies and, for a fixed amount, each version's own. */
const PriceEditor = ({ price, set, currency, manual, versions, disabled, label }: { price: PriceDraft | null; set: (p: PriceDraft | null) => void; currency: string; manual: readonly string[]; versions: Props['versions']; disabled: boolean; label: string }) => {
  if (!price) {
    return (
      <p className="df-question-free">
        <span>{words.priceFree}</span>
        {!disabled && <span aria-hidden="true">·</span>}
        {!disabled && (
          <button type="button" className="df-editor-link" aria-label={`${words.priceAdd}: ${label}`} onClick={() => set(newPrice())}>
            {words.priceAdd}
          </button>
        )}
      </p>
    )
  }
  return (
    <fieldset className="df-question-price" disabled={disabled}>
      <legend className="df-visually-hidden">{label}</legend>
      <div className="df-question-price-fields">
        <label>
          {words.priceKind}
          <select value={price.mode} onChange={(e) => set({ ...price, mode: e.target.value === 'PERCENT' ? 'PERCENT' : 'FIXED' })}>
            <option value="FIXED">{words.amountFixed}</option>
            <option value="PERCENT">{words.amountPercent}</option>
          </select>
        </label>
        {price.mode === 'PERCENT' ? (
          <label>
            {words.percent}
            <input inputMode="decimal" value={price.percent} onChange={(e) => set({ ...price, percent: e.target.value })} />
          </label>
        ) : (
          <>
            <label>
              {fill(words.amount, { currency })}
              <input inputMode="decimal" value={price.amount} onChange={(e) => set({ ...price, amount: e.target.value })} />
            </label>
            {manual.map((c) => (
              <label key={c}>
                {fill(words.manual, { currency: c })}
                <input inputMode="decimal" value={price.manual[c] ?? ''} onChange={(e) => set({ ...price, manual: { ...price.manual, [c]: e.target.value } })} />
              </label>
            ))}
          </>
        )}
        <label>
          {words.when}
          <select value={price.per} onChange={(e) => set({ ...price, per: e.target.value === 'LINE' ? 'LINE' : 'ITEM' })}>
            <option value="ITEM">{words.perItem}</option>
            <option value="LINE">{words.perLine}</option>
          </select>
        </label>
      </div>
      <div className="df-question-price-foot">
        {price.mode === 'FIXED' && versions.length > 1 && (
          <details>
            <summary>{words.byVersion}</summary>
            <p className="df-editor-hint">{words.byVersionHint}</p>
            {versions.map((v) => (
              <label key={v.key}>
                {v.label}
                <input inputMode="decimal" value={price.byVersion[v.key] ?? ''} onChange={(e) => set({ ...price, byVersion: { ...price.byVersion, [v.key]: e.target.value } })} />
              </label>
            ))}
          </details>
        )}
        {!disabled && (
          <button type="button" className="df-editor-link" onClick={() => set(null)}>
            {words.priceRemove}
          </button>
        )}
      </div>
    </fieldset>
  )
}

const OptionRow = ({ option, set, setPhoto, remove, move, first, last, props, problems }: { option: OptionDraft; set: (o: OptionDraft) => void; setPhoto: (assetId: string) => void; remove: () => void; move: (by: -1 | 1) => void; first: boolean; last: boolean; props: Props; problems: readonly OptionProblem[] }) => {
  const { currency, manual, versions, disabled } = props
  const [uploading, setUploading] = useState(false)
  const [photoFailed, setPhotoFailed] = useState(false)
  const name = option.label || words.option
  return (
    <li className="df-question-choice">
      <div className="df-question-top">
        <span className="df-question-photo">
          {uploading ? (
            <span className="df-editor-spinner" role="status" aria-label={words.photoUploading} />
          ) : disabled ? (
            option.photoAssetId && <AssetImage url={`/api/assets/${option.photoAssetId}`} alt="" className="df-question-photo-img" placeholder="" />
          ) : (
            <label title={option.photoAssetId ? words.photoChange : words.photoAdd}>
              {option.photoAssetId ? <AssetImage url={`/api/assets/${option.photoAssetId}`} alt="" className="df-question-photo-img" placeholder="" /> : <span aria-hidden="true">＋</span>}
              <input
                type="file"
                accept="image/*"
                className="df-visually-hidden"
                aria-label={`${option.photoAssetId ? words.photoChange : words.photoAdd}: ${name}`}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  setUploading(true)
                  setPhotoFailed(false)
                  uploadPhoto(file)
                    .then((result) => {
                      // By the option's key against the latest list, so edits made meanwhile, or a move, are kept (never this render's copy).
                      if (result.ok) setPhoto(result.assetId)
                      else setPhotoFailed(true)
                    }, () => setPhotoFailed(true))
                    .finally(() => setUploading(false))
                }}
              />
            </label>
          )}
        </span>
        <input className="df-question-name" aria-label={words.option} maxLength={100} placeholder={words.optionPlaceholder} value={option.label} readOnly={disabled} aria-invalid={problems.some((p) => p.option === option.key && p.field !== 'price') || undefined} onChange={(e) => set({ ...option, label: e.target.value })} />
        <label className="df-editor-switch">
          <input type="checkbox" checked={option.available} disabled={disabled} onChange={(e) => set({ ...option, available: e.target.checked })} />
          {words.available}
        </label>
        {!disabled && option.photoAssetId && (
          <button type="button" className="df-editor-link" aria-label={`${words.photoRemove}: ${name}`} onClick={() => set({ ...option, photoAssetId: null })}>
            {words.photoRemove}
          </button>
        )}
        {!disabled && (
          <span className="df-question-actions">
            <button type="button" className="df-question-icon" disabled={first} title={words.moveUp} aria-label={`${words.moveUp}: ${name}`} onClick={() => move(-1)}>
              <Icon name="up" size={16} />
            </button>
            <button type="button" className="df-question-icon" disabled={last} title={words.moveDown} aria-label={`${words.moveDown}: ${name}`} onClick={() => move(1)}>
              <Icon name="down" size={16} />
            </button>
            <button type="button" className="df-question-icon df-question-icon-danger" title={words.removeOption} aria-label={`${words.removeOption}: ${name}`} onClick={remove}>
              <Icon name="close" size={16} />
            </button>
          </span>
        )}
      </div>
      <Problem problems={problems} field="label" option={option.key} currency={currency} />
      <Problem problems={problems} field="duplicate" option={option.key} currency={currency} />
      {photoFailed && (
        <p className="df-editor-problem" role="alert">
          {words.photoFailed}
        </p>
      )}
      <PriceEditor price={option.price} set={(price) => set({ ...option, price })} currency={currency} manual={manual} versions={versions} disabled={disabled} label={name} />
      <Problem problems={problems} field="price" option={option.key} currency={currency} percent={option.price?.mode === 'PERCENT'} />
    </li>
  )
}

type Source = { id: string; name: string }

/** U12: a search of the products that have options (debounced, newest answer wins), a confirm that says what's replaced, and what couldn't come. */
const CopyOptions = ({ copy, has }: { copy: NonNullable<Props['copy']>; has: boolean }) => {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [found, setFound] = useState<{ kind: 'idle' } | { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; list: Source[] }>({ kind: 'idle' })
  const [chosen, setChosen] = useState<Source | null>(null)
  const [state, setState] = useState<{ kind: 'idle' } | { kind: 'copying' } | { kind: 'done'; copied: CopiedQuestions } | { kind: 'failed' }>({ kind: 'idle' })
  const asked = useRef(0)
  useEffect(() => {
    if (!open) return
    const ask = (asked.current += 1)
    setFound({ kind: 'loading' })
    const timer = setTimeout(() => {
      searchProductsWithQuestions(search).then(
        (list) => ask === asked.current && setFound({ kind: 'ready', list: list.filter((p) => p.id !== copy.productId) }),
        () => ask === asked.current && setFound({ kind: 'failed' }),
      )
    }, 250)
    return () => clearTimeout(timer)
  }, [open, search, copy.productId])
  if (copy.dirty) return <p className="df-editor-hint">{`${words.copy}: ${words.copySave}`}</p>
  if (!open) {
    return (
      <button type="button" className="df-editor-link" onClick={() => setOpen(true)}>
        {words.copy}
      </button>
    )
  }
  return (
    <div className="df-question-copy">
      <label>
        {words.copySearch}
        <input value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      {found.kind === 'loading' && <p role="status">{words.copySearching}</p>}
      {found.kind === 'failed' && <p role="alert">{words.copySearchFailed}</p>}
      {found.kind === 'ready' && found.list.length === 0 && <p className="df-editor-hint">{words.copyNone}</p>}
      {found.kind === 'ready' && found.list.length > 0 && (
        <ul>
          {found.list.map((p) => (
            <li key={p.id}>
              <button type="button" className="df-editor-link" onClick={() => setChosen(p)}>
                {p.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={chosen !== null && state.kind !== 'done'}
        title={words.copy}
        target={chosen?.name ?? ''}
        consequence={chosen ? fill(has ? words.copyConfirm : words.copyConfirmNone, { name: chosen.name }) : ''}
        confirmLabel={words.copyYes}
        cancelLabel={words.keep}
        danger={has}
        blocked={state.kind === 'copying' ? words.copyCopying : null}
        error={state.kind === 'failed' ? words.copyFailed : null}
        onConfirm={() => {
          if (!chosen) return
          setState({ kind: 'copying' })
          copyProductQuestions(chosen.id, copy.productId, copy.revision).then(
            (copied) => {
              setState({ kind: 'done', copied })
              copy.onCopied(copied)
            },
            () => setState({ kind: 'failed' }),
          )
        }}
        onCancel={() => {
          setChosen(null)
          setState({ kind: 'idle' })
        }}
      />
      {state.kind === 'done' && (
        <p role="status">
          {words.copyDone}{' '}
          {state.copied.droppedAmounts + state.copied.droppedPhotos > 0 && fill(words.copyDropped, { amounts: formatCount(state.copied.droppedAmounts), photos: formatCount(state.copied.droppedPhotos) })}
        </p>
      )}
    </div>
  )
}

const displays: readonly { value: CustomiseDisplay; label: string; hint: string }[] = [
  { value: 'MODAL', label: words.displayModal, hint: words.displayModalHint },
  { value: 'PRODUCT_PAGE', label: words.displayPage, hint: words.displayPageHint },
  { value: 'HIDDEN', label: words.displayHidden, hint: words.displayHiddenHint },
]

export const QuestionsSection = (props: Props) => {
  const { draft, update, disabled, currency } = props
  const customise = draft.customise
  const options = customise.options
  const [open, setOpen] = useState(false)
  const problems = optionProblems(customise, currency)
  const set = (change: (c: CustomiseDraft) => CustomiseDraft) => update((d) => ({ ...d, customise: change(d.customise) }))
  const setOptions = (change: (list: OptionDraft[]) => OptionDraft[]) => set((c) => ({ ...c, options: change(c.options) }))
  const summary = options.length > 0 ? fill(plural(words.count, options.length), { count: formatCount(options.length) }) : customise.note ? words.note : words.hint
  return (
    <Section title={words.title} summary={summary} open={open} onToggle={() => setOpen((o) => !o)} problem={problems.length > 0}>
      <fieldset className="df-question-display" disabled={disabled}>
        <legend>{words.display}</legend>
        <div className="df-question-places">
          {displays.map((d) => (
            <div key={d.value} className="df-question-place">
              <input type="radio" id={`customise-display-${d.value}`} name="customise-display" aria-describedby={`customise-display-${d.value}-hint`} checked={customise.display === d.value} onChange={() => set((c) => ({ ...c, display: d.value }))} />
              <span>
                <label htmlFor={`customise-display-${d.value}`}>{d.label}</label>
                <span id={`customise-display-${d.value}-hint`} className="df-editor-hint">
                  {d.hint}
                </span>
              </span>
            </div>
          ))}
        </div>
      </fieldset>
      {options.length === 0 && <p className="df-editor-hint">{words.explain}</p>}
      {options.length > 0 && <p className="df-editor-label">{words.options}</p>}
      <ul className="df-question-choices">
        {options.map((o, i) => (
          <OptionRow
            key={o.key}
            option={o}
            props={props}
            problems={problems}
            set={(next) => setOptions((list) => list.map((x) => (x.key === o.key ? next : x)))}
            setPhoto={(photoAssetId) => setOptions((list) => list.map((x) => (x.key === o.key ? { ...x, photoAssetId } : x)))}
            remove={() => setOptions((list) => list.filter((x) => x.key !== o.key))}
            first={i === 0}
            last={i === options.length - 1}
            move={(by) =>
              setOptions((list) => {
                const moved = [...list]
                const [one] = moved.splice(i, 1)
                if (one) moved.splice(i + by, 0, one)
                return moved
              })
            }
          />
        ))}
      </ul>
      {!disabled &&
        (options.length < maxOptions ? (
          <button type="button" className="df-question-add" onClick={() => setOptions((list) => [...list, newOption()])}>
            {words.addOption}
          </button>
        ) : (
          <p className="df-editor-hint">{words.optionLimit}</p>
        ))}
      <div className="df-question-note">
        <label className="df-editor-switch">
          <input type="checkbox" checked={customise.note} disabled={disabled} aria-describedby="customise-note-hint" onChange={(e) => set((c) => ({ ...c, note: e.target.checked }))} />
          {words.noteToggle}
        </label>
        <p id="customise-note-hint" className="df-editor-hint">
          {words.noteHint}
        </p>
      </div>
      {!disabled && props.copy && <CopyOptions copy={props.copy} has={options.length > 0 || customise.note} />}
    </Section>
  )
}
