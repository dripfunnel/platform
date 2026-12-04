import { ConfirmDialog, Icon } from '@dripfunnel/shared/ui'
import { useEffect, useRef, useState } from 'react'
import { copyProductQuestions, searchProductsWithQuestions, uploadPhoto, type CopiedQuestions } from '../../api/productEditor'
import { fill, formatCount, messages, plural } from '../../messages'
import { AssetImage } from '../common/AssetImage'
import type { Draft } from '../common/productDraft'
import {
  maxChoices,
  newChoice,
  newPrice,
  newQuestion,
  questionProblems,
  questionRoom,
  summaryOf,
  withValidConditions,
  type ChoiceDraft,
  type CustomiseDisplay,
  type CustomiseDraft,
  type PriceDraft,
  type QuestionDraft,
  type QuestionKind,
  type QuestionProblem,
} from '../common/productQuestions'
import type { Update } from './EditorCards'
import { Section } from './EditorSections'

// Customisation (CATALOG-DESIGN §6 U; #1827, #1903): where the shop shows it, the questions with every rule of U1–U18, and the
// message. No prototype draws it (decided on #1367): §6 U decides its layout, states and words.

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

const problemText = (p: QuestionProblem, currency: string, percent: boolean) =>
  ({
    label: p.choice ? words.choiceLabelRequired : words.labelRequired,
    choices: words.choiceRequired,
    picks: words.picksWrong,
    free: words.freeWrong,
    maxLength: words.lengthWrong,
    maxFiles: words.filesWrong,
    price: percent ? words.percentWrong : fill(words.priceWrong, { currency }),
    quantity: words.quantityWrong,
    versions: words.versionsNone,
    versionsChanged: words.versionsChanged,
  })[p.field]

const Problem = ({ problems, field, choice = null, currency, percent = false }: { problems: readonly QuestionProblem[]; field: QuestionProblem['field']; choice?: string | null; currency: string; percent?: boolean }) => {
  const found = problems.find((p) => p.field === field && p.choice === choice)
  return found ? (
    <p className="df-editor-problem" role="alert">
      {problemText(found, currency, percent)}
    </p>
  ) : null
}

/** U7: Free and "Add a price", then the amount, when it applies and, for a fixed amount, each version's own. */
const PriceEditor = ({ price, set, kind, currency, manual, versions, disabled, label }: { price: PriceDraft | null; set: (p: PriceDraft | null) => void; kind: QuestionKind; currency: string; manual: readonly string[]; versions: Props['versions']; disabled: boolean; label: string }) => {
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
  const modes = (['FIXED', 'PERCENT', ...(kind === 'TEXT' ? ['PER_CHARACTER' as const] : [])] as const).map((m) => ({ m, text: m === 'FIXED' ? words.amountFixed : m === 'PERCENT' ? words.amountPercent : words.amountPerChar }))
  return (
    <fieldset className="df-question-price" disabled={disabled}>
      <legend className="df-visually-hidden">{label}</legend>
      <div className="df-question-price-fields">
        <label>
          {words.priceKind}
          <select value={price.mode} onChange={(e) => set({ ...price, mode: modes.find((x) => x.m === e.target.value)?.m ?? 'FIXED' })}>
            {modes.map(({ m, text }) => (
              <option key={m} value={m}>
                {text}
              </option>
            ))}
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

const MoveButtons = ({ name, first, last, move, remove, removeLabel }: { name: string; first: boolean; last: boolean; move: (by: -1 | 1) => void; remove: () => void; removeLabel: string }) => (
  <span className="df-question-actions">
    <button type="button" className="df-question-icon" disabled={first} title={words.moveUp} aria-label={`${words.moveUp}: ${name}`} onClick={() => move(-1)}>
      <Icon name="up" size={16} />
    </button>
    <button type="button" className="df-question-icon" disabled={last} title={words.moveDown} aria-label={`${words.moveDown}: ${name}`} onClick={() => move(1)}>
      <Icon name="down" size={16} />
    </button>
    <button type="button" className="df-question-icon df-question-icon-danger" title={removeLabel} aria-label={`${removeLabel}: ${name}`} onClick={remove}>
      <Icon name="close" size={16} />
    </button>
  </span>
)

const ChoiceRow = ({ choice, set, setPhoto, remove, move, first, last, many, props, problems, questionKey }: { choice: ChoiceDraft; set: (c: ChoiceDraft) => void; setPhoto: (assetId: string) => void; remove: () => void; move: (by: -1 | 1) => void; first: boolean; last: boolean; many: boolean; props: Props; problems: readonly QuestionProblem[]; questionKey: string }) => {
  const { currency, manual, versions, disabled } = props
  const [uploading, setUploading] = useState(false)
  const [photoFailed, setPhotoFailed] = useState(false)
  const own = problems.filter((p) => p.question === questionKey)
  const name = choice.label || words.choice
  return (
    <li className="df-question-choice">
      <div className="df-question-top">
        <span className="df-question-photo">
          {uploading ? (
            <span className="df-editor-spinner" role="status" aria-label={words.photoUploading} />
          ) : disabled ? (
            choice.photoAssetId && <AssetImage url={`/api/assets/${choice.photoAssetId}`} alt="" className="df-question-photo-img" placeholder="" />
          ) : (
            <label title={choice.photoAssetId ? words.photoChange : words.photoAdd}>
              {choice.photoAssetId ? <AssetImage url={`/api/assets/${choice.photoAssetId}`} alt="" className="df-question-photo-img" placeholder="" /> : <span aria-hidden="true">＋</span>}
              <input
                type="file"
                accept="image/*"
                className="df-visually-hidden"
                aria-label={`${choice.photoAssetId ? words.photoChange : words.photoAdd}: ${name}`}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  setUploading(true)
                  setPhotoFailed(false)
                  uploadPhoto(file)
                    .then((result) => {
                      // By the choice's key against the latest list, so edits made meanwhile, or a move, are kept (never this render's copy).
                      if (result.ok) setPhoto(result.assetId)
                      else setPhotoFailed(true)
                    }, () => setPhotoFailed(true))
                    .finally(() => setUploading(false))
                }}
              />
            </label>
          )}
        </span>
        <input className="df-question-name" aria-label={words.choice} maxLength={100} placeholder={words.choicePlaceholder} value={choice.label} readOnly={disabled} aria-invalid={own.some((p) => p.choice === choice.key && p.field === 'label') || undefined} onChange={(e) => set({ ...choice, label: e.target.value })} />
        <label className="df-editor-switch">
          <input type="checkbox" checked={choice.available} disabled={disabled} onChange={(e) => set({ ...choice, available: e.target.checked })} />
          {words.available}
        </label>
        {!disabled && choice.photoAssetId && (
          <button type="button" className="df-editor-link" aria-label={`${words.photoRemove}: ${name}`} onClick={() => set({ ...choice, photoAssetId: null })}>
            {words.photoRemove}
          </button>
        )}
        {!disabled && <MoveButtons name={name} first={first} last={last} move={move} remove={remove} removeLabel={words.removeChoice} />}
      </div>
      <Problem problems={own} field="label" choice={choice.key} currency={currency} />
      {photoFailed && (
        <p className="df-editor-problem" role="alert">
          {words.photoFailed}
        </p>
      )}
      {many && (
        <label className="df-question-inline df-question-indent">
          {fill(words.maxQuantity, { n: choice.maxQuantity })}
          <input className="df-question-number" inputMode="numeric" value={choice.maxQuantity} readOnly={disabled} onChange={(e) => set({ ...choice, maxQuantity: e.target.value })} />
        </label>
      )}
      <Problem problems={own} field="quantity" choice={choice.key} currency={currency} />
      <PriceEditor price={choice.price} set={(price) => set({ ...choice, price })} kind="CHOICE" currency={currency} manual={manual} versions={versions} disabled={disabled} label={name} />
      <Problem problems={own} field="price" choice={choice.key} currency={currency} percent={choice.price?.mode === 'PERCENT'} />
    </li>
  )
}

const QuestionCard = ({ q, index, all, setQ, patchChoice, move, remove, props, problems }: { q: QuestionDraft; index: number; all: readonly QuestionDraft[]; setQ: (q: QuestionDraft) => void; patchChoice: (choiceKey: string, patch: Partial<ChoiceDraft>) => void; move: (by: -1 | 1) => void; remove: () => void; props: Props; problems: readonly QuestionProblem[] }) => {
  const { disabled, currency, manual, versions } = props
  const [confirming, setConfirming] = useState(false)
  const own = problems.filter((p) => p.question === q.key && p.choice === null)
  const s = summaryOf(q)
  const name = q.label || words.question
  const summary =
    q.kind === 'CHOICE'
      ? [s.maxPicks > 1 ? fill(words.summaryChoice, { max: formatCount(s.maxPicks) }) : words.summaryOne, ...(s.freePicks > 0 ? [fill(words.summaryFree, { n: formatCount(s.freePicks) })] : [])].join(' · ')
      : q.kind === 'TEXT'
        ? fill(words.summaryText, { n: formatCount(s.maxLength) })
        : fill(plural(words.summaryUpload, s.maxFiles), { n: formatCount(s.maxFiles) })
  // U9: only the choice lists above it with no condition of their own.
  const candidates = all.slice(0, index).filter((x) => x.kind === 'CHOICE' && x.shownIf === null)
  const many = Number(q.maxPicks) > 1
  return (
    <li className="df-question-card">
      <header className="df-question-head">
        <span className="df-question-tags">
          <span className="df-question-tag">{q.kind === 'CHOICE' ? words.kindChoice : q.kind === 'TEXT' ? words.kindText : words.kindUpload}</span>
          <span>{s.required ? words.required : words.optional}</span>
          <span>{summary}</span>
        </span>
        {!disabled && <MoveButtons name={name} first={index === 0} last={index === all.length - 1} move={move} remove={() => setConfirming(true)} removeLabel={words.delete} />}
      </header>
      <ConfirmDialog
        open={confirming}
        title={words.deleteYes}
        target={name}
        consequence={fill(words.deleteConfirm, { label: name })}
        confirmLabel={words.deleteYes}
        cancelLabel={words.keep}
        danger
        onConfirm={() => {
          setConfirming(false)
          remove()
        }}
        onCancel={() => setConfirming(false)}
      />
      <div className="df-question-fields">
        <label>
          {words.question}
          <input maxLength={200} placeholder={words.questionPlaceholder} value={q.label} readOnly={disabled} aria-invalid={own.some((p) => p.field === 'label') || undefined} onChange={(e) => setQ({ ...q, label: e.target.value })} />
        </label>
        {/* #1903: no longer offered; help saved before stays editable so it can be cleared. */}
        {q.help !== '' && (
          <label>
            {words.help}
            <input maxLength={500} value={q.help} readOnly={disabled} onChange={(e) => setQ({ ...q, help: e.target.value })} />
          </label>
        )}
      </div>
      <Problem problems={own} field="label" currency={currency} />
      {q.kind === 'CHOICE' && (
        <>
          <p className="df-editor-label">{words.choices}</p>
          <ul className="df-question-choices">
            {q.choices.map((c, ci) => (
              <ChoiceRow
                key={c.key}
                choice={c}
                many={many}
                questionKey={q.key}
                problems={problems}
                props={props}
                setPhoto={(photoAssetId) => patchChoice(c.key, { photoAssetId })}
                set={(next) => setQ({ ...q, choices: q.choices.map((x, j) => (j === ci ? next : x)) })}
                remove={() => setQ({ ...q, choices: q.choices.filter((_, j) => j !== ci) })}
                first={ci === 0}
                last={ci === q.choices.length - 1}
                move={(by) => {
                  const moved = [...q.choices]
                  const [one] = moved.splice(ci, 1)
                  if (one) moved.splice(ci + by, 0, one)
                  setQ({ ...q, choices: moved })
                }}
              />
            ))}
          </ul>
          <Problem problems={own} field="choices" currency={currency} />
          {!disabled &&
            (q.choices.length < maxChoices ? (
              <button type="button" className="df-question-add" onClick={() => setQ({ ...q, choices: [...q.choices, newChoice()] })}>
                {words.addChoiceRow}
              </button>
            ) : (
              <p className="df-editor-hint">{words.choiceLimit}</p>
            ))}
          <fieldset className="df-question-rules" disabled={disabled}>
            <legend>{words.howMany}</legend>
            <label className="df-editor-switch">
              <input type="radio" name={`${q.key}-many`} checked={!many} onChange={() => setQ({ ...q, maxPicks: '1', minPicks: q.required ? '1' : '0', freePicks: '0' })} />
              {words.pickOne}
            </label>
            <div className="df-question-line">
              <label className="df-editor-switch">
                <input type="radio" name={`${q.key}-many`} checked={many} onChange={() => setQ({ ...q, maxPicks: '3' })} />
                {words.pickUpTo}
              </label>
              {many && (
                <>
                  <input className="df-question-number" aria-label={words.pickUpTo} inputMode="numeric" value={q.maxPicks} onChange={(e) => setQ({ ...q, maxPicks: e.target.value })} />
                  <label className="df-question-inline">
                    {words.atLeast}
                    <input className="df-question-number" inputMode="numeric" value={q.minPicks} onChange={(e) => setQ({ ...q, minPicks: e.target.value, required: Number(e.target.value) >= 1 })} />
                  </label>
                </>
              )}
            </div>
            {many && q.choices.some((c) => c.price !== null) && (
              <label className="df-question-inline">
                {fill(words.free, { n: q.freePicks })}
                <input className="df-question-number" inputMode="numeric" value={q.freePicks} onChange={(e) => setQ({ ...q, freePicks: e.target.value })} />
              </label>
            )}
            {!many && (
              <label className="df-editor-switch">
                <input type="checkbox" checked={Number(q.minPicks) >= 1} onChange={(e) => setQ({ ...q, required: e.target.checked, minPicks: e.target.checked ? '1' : '0' })} />
                {words.required}
              </label>
            )}
          </fieldset>
          <Problem problems={own} field="picks" currency={currency} />
          <Problem problems={own} field="free" currency={currency} />
        </>
      )}
      {q.kind === 'TEXT' && (
        <fieldset className="df-question-rules" disabled={disabled}>
          <legend className="df-visually-hidden">{words.kindText}</legend>
          <div className="df-question-line">
            <label className="df-editor-switch">
              <input type="radio" name={`${q.key}-lines`} checked={!q.multiline} onChange={() => setQ({ ...q, multiline: false })} />
              {words.single}
            </label>
            <label className="df-editor-switch">
              <input type="radio" name={`${q.key}-lines`} checked={q.multiline} onChange={() => setQ({ ...q, multiline: true })} />
              {words.paragraph}
            </label>
          </div>
          <label className="df-question-inline">
            {words.maxLength}
            <input className="df-question-number" inputMode="numeric" value={q.maxLength} onChange={(e) => setQ({ ...q, maxLength: e.target.value })} />
          </label>
          <Problem problems={own} field="maxLength" currency={currency} />
          <label className="df-question-field">
            {words.example}
            <input maxLength={100} value={q.example} onChange={(e) => setQ({ ...q, example: e.target.value })} />
          </label>
        </fieldset>
      )}
      {q.kind === 'UPLOAD' && (
        <fieldset className="df-question-rules" disabled={disabled}>
          <legend className="df-visually-hidden">{words.kindUpload}</legend>
          <label className="df-question-field">
            {words.accepts}
            <select value={q.accept} onChange={(e) => setQ({ ...q, accept: e.target.value === 'PDF' ? 'PDF' : e.target.value === 'IMAGE_PDF' ? 'IMAGE_PDF' : 'IMAGE' })}>
              <option value="IMAGE">{words.acceptImage}</option>
              <option value="PDF">{words.acceptPdf}</option>
              <option value="IMAGE_PDF">{words.acceptBoth}</option>
            </select>
          </label>
          <label className="df-question-inline">
            {words.maxFiles}
            <input className="df-question-number" inputMode="numeric" value={q.maxFiles} onChange={(e) => setQ({ ...q, maxFiles: e.target.value })} />
          </label>
          <Problem problems={own} field="maxFiles" currency={currency} />
          <p className="df-editor-hint">{words.sizeNote}</p>
        </fieldset>
      )}
      {q.kind !== 'CHOICE' && (
        <>
          <label className="df-editor-switch">
            <input type="checkbox" checked={q.required} disabled={disabled} onChange={(e) => setQ({ ...q, required: e.target.checked })} />
            {words.required}
          </label>
          <PriceEditor price={q.price} set={(price) => setQ({ ...q, price })} kind={q.kind} currency={currency} manual={manual} versions={versions} disabled={disabled} label={name} />
          <Problem problems={own} field="price" currency={currency} percent={q.price?.mode === 'PERCENT'} />
        </>
      )}
      {/* #1903: no longer offered; a question saved with one keeps it, shown here so it can be taken off. */}
      {q.shownIf !== null && (
        <label className="df-question-field">
          {words.onlyWhen}
          <select
            disabled={disabled}
            value={`${q.shownIf.question}:${q.shownIf.choice}`}
            onChange={(e) => {
              const [question = '', choice = ''] = e.target.value.split(':')
              setQ({ ...q, shownIf: e.target.value === '' ? null : { question, choice } })
            }}
          >
            <option value="">{words.onlyWhenAlways}</option>
            {candidates.flatMap((x) =>
              x.choices.map((c) => (
                <option key={`${x.key}:${c.key}`} value={`${x.key}:${c.key}`}>
                  {fill(words.onlyWhenOption, { question: x.label || words.question, choice: c.label || words.choice })}
                </option>
              )),
            )}
          </select>
        </label>
      )}
      {versions.length > 1 && q.versions !== null && (
        <fieldset className="df-question-rules" disabled={disabled}>
          <legend>{words.versions}</legend>
          <div className="df-question-line">
            {versions.map((v) => {
              const ticked = q.versions === null || q.versions.includes(v.key)
              return (
                <label key={v.key} className="df-editor-switch">
                  <input
                    type="checkbox"
                    checked={ticked}
                    onChange={(e) => {
                      const now = new Set(q.versions ?? versions.map((x) => x.key))
                      if (e.target.checked) now.add(v.key)
                      else now.delete(v.key)
                      // All ticked is every version, stored as none (U10).
                      setQ({ ...q, versions: now.size === versions.length ? null : [...now] })
                    }}
                  />
                  {v.label}
                </label>
              )
            })}
          </div>
          <Problem problems={own} field="versions" currency={currency} />
          <Problem problems={own} field="versionsChanged" currency={currency} />
        </fieldset>
      )}
    </li>
  )
}

type Source = { id: string; name: string; questionCount: number }

/** U12: a search of the products that have questions (debounced, newest answer wins), a confirm that names what's replaced, and what couldn't come. */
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
  const count = (n: number) => fill(plural(words.count, n), { count: formatCount(n) })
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
                {fill(words.copyItem, { name: p.name, count: count(p.questionCount) })}
              </button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={chosen !== null && state.kind !== 'done'}
        title={words.copy}
        target={chosen?.name ?? ''}
        consequence={chosen ? fill(has ? words.copyConfirm : words.copyConfirmNone, { count: count(chosen.questionCount), name: chosen.name }) : ''}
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
          {state.copied.droppedAmounts + state.copied.droppedVersionLimits + state.copied.droppedPhotos > 0 &&
            fill(words.copyDropped, { amounts: formatCount(state.copied.droppedAmounts), limits: formatCount(state.copied.droppedVersionLimits), photos: formatCount(state.copied.droppedPhotos) })}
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
  const questions = customise.questions
  const [open, setOpen] = useState(false)
  const problems = questionProblems(questions, currency, props.versions.length > 1 ? props.versions.map((v) => v.key) : null)
  const set = (change: (c: CustomiseDraft) => CustomiseDraft) => update((d) => ({ ...d, customise: change(d.customise) }))
  // Every change keeps conditions valid: a removed or moved choice or question clears what pointed at it (U9).
  const setQuestions = (change: (q: QuestionDraft[]) => QuestionDraft[]) => set((c) => ({ ...c, questions: withValidConditions(change(c.questions)) }))
  const room = questionRoom(customise)
  const summary = questions.length > 0 ? fill(plural(words.count, questions.length), { count: formatCount(questions.length) }) : customise.note ? words.note : words.hint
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
      {questions.length === 0 && <p className="df-editor-hint">{words.explain}</p>}
      <ol className="df-questions">
        {questions.map((q, i) => (
          <QuestionCard
            key={q.key}
            q={q}
            index={i}
            all={questions}
            props={props}
            problems={problems}
            setQ={(next) => setQuestions((list) => list.map((x) => (x.key === q.key ? next : x)))}
            patchChoice={(choiceKey, patch) => setQuestions((list) => list.map((x) => (x.key === q.key ? { ...x, choices: x.choices.map((c) => (c.key === choiceKey ? { ...c, ...patch } : c)) } : x)))}
            move={(by) =>
              setQuestions((list) => {
                const moved = [...list]
                const [one] = moved.splice(i, 1)
                if (one) moved.splice(i + by, 0, one)
                // A condition can only point up the list (U9): one that now points down is cleared.
                return moved.map((x, j) => (x.shownIf && moved.findIndex((y) => y.key === x.shownIf?.question) > j ? { ...x, shownIf: null } : x))
              })
            }
            remove={() => setQuestions((list) => list.filter((x) => x.key !== q.key).map((x) => (x.shownIf?.question === q.key ? { ...x, shownIf: null } : x)))}
          />
        ))}
      </ol>
      {!disabled &&
        (room > 0 ? (
          <div className="df-question-adds" role="group" aria-label={words.add}>
            {(['CHOICE', 'TEXT', 'UPLOAD'] as const).map((kind) => (
              <button key={kind} type="button" className="df-question-add" onClick={() => setQuestions((list) => [...list, newQuestion(kind)])}>
                {`+ ${kind === 'CHOICE' ? words.addChoice : kind === 'TEXT' ? words.addText : words.addUpload}`}
              </button>
            ))}
          </div>
        ) : (
          <p className="df-editor-hint">{words.limit}</p>
        ))}
      <div className="df-question-note">
        <label className="df-editor-switch">
          <input type="checkbox" checked={customise.note} disabled={disabled || (!customise.note && room === 0)} aria-describedby="customise-note-hint" onChange={(e) => set((c) => ({ ...c, note: e.target.checked }))} />
          {words.noteToggle}
        </label>
        <p id="customise-note-hint" className="df-editor-hint">
          {words.noteHint}
        </p>
      </div>
      {!disabled && props.copy && <CopyOptions copy={props.copy} has={questions.length > 0 || customise.note} />}
    </Section>
  )
}
