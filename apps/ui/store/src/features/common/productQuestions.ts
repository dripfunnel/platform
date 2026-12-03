import { minorOf, moneyText } from '@dripfunnel/shared/format'

// A product's Customisation as the editor edits it (CATALOG-DESIGN §6 U; #1827): options with a price and a photo, and a note,
// saved as one optional choice list and one free text question. Amounts are typed in major units, versions by their choices.

export type PriceMode = 'FIXED' | 'PERCENT'
export type CustomiseDisplay = 'MODAL' | 'PRODUCT_PAGE' | 'HIDDEN'

export const maxOptions = 50
export const noteLength = 500

export interface PriceDraft {
  mode: PriceMode
  per: 'ITEM' | 'LINE'
  /** Major units in the pricing currency, as typed. */
  amount: string
  /** Whole percent of the version's price ("10"), for PERCENT. */
  percent: string
  /** Major units by manual currency (U7); one left empty makes it not available in that currency. */
  manual: Record<string, string>
  /** A version's own amount by its choices' key (U7 "Different amount for each version"); empty uses `amount`. */
  byVersion: Record<string, string>
}

export interface OptionDraft {
  id: string | null
  /** The editor's own name for it, so a photo arriving after a move still lands on it. */
  key: string
  label: string
  available: boolean
  photoAssetId: string | null
  price: PriceDraft | null
}

export interface CustomiseDraft {
  display: CustomiseDisplay
  options: OptionDraft[]
  note: boolean
  /** The stored list's and note's ids, so a save keeps them and a cart's answers still name them. */
  listId: string | null
  noteId: string | null
}

/** As the Store API reads them (apps/api/schema/store.graphql ProductQuestion). */
export interface StoredPrice {
  mode: string
  per: string
  percentBps: number | null
  amounts: { currency: string; amount: string }[]
  versionAmounts: { versionId: string; amounts: { currency: string; amount: string }[] }[]
}
export interface StoredQuestion {
  id: string
  kind: string
  choices: { id: string; label: string; photoAssetId: string | null; available: boolean; price: StoredPrice | null }[]
}

let next = 0
/** A key no other option in this editor has. */
export const newKey = (): string => `o${(next += 1)}`

export const newPrice = (): PriceDraft => ({ mode: 'FIXED', per: 'ITEM', amount: '', percent: '', manual: {}, byVersion: {} })

export const newOption = (label = ''): OptionDraft => ({ id: null, key: newKey(), label, available: true, photoAssetId: null, price: null })

export const blankCustomise = (): CustomiseDraft => ({ display: 'MODAL', options: [], note: false, listId: null, noteId: null })

const textOf = (minor: string | undefined, currency: string) => (minor === undefined ? '' : moneyText({ amount: Number(minor), currency }))

const priceDraftOf = (p: StoredPrice | null, currency: string, keyOfVersion: (id: string) => string | null): PriceDraft | null => {
  if (!p) return null
  return {
    mode: p.mode === 'PERCENT' ? 'PERCENT' : 'FIXED',
    per: p.per === 'LINE' ? 'LINE' : 'ITEM',
    amount: textOf(p.amounts.find((a) => a.currency === currency)?.amount, currency),
    percent: p.percentBps === null ? '' : String(p.percentBps / 100),
    manual: Object.fromEntries(p.amounts.filter((a) => a.currency !== currency).map((a) => [a.currency, textOf(a.amount, a.currency)])),
    byVersion: Object.fromEntries(
      p.versionAmounts.flatMap((v) => {
        const key = keyOfVersion(v.versionId)
        const amount = v.amounts.find((a) => a.currency === currency)?.amount
        return key && amount !== undefined ? [[key, textOf(amount, currency)]] : []
      }),
    ),
  }
}

/**
 * The stored questions as Customisation: every choice list's choices become options (only the first list's keep their ids,
 * since a choice can't move to another list), and any text question is the note. Photo and file questions aren't kept.
 */
export const customiseDraftOf = (stored: readonly StoredQuestion[], display: string, currency: string, keyOfVersion: (id: string) => string | null): CustomiseDraft => {
  const lists = stored.filter((q) => q.kind === 'CHOICE')
  const listId = lists[0]?.id ?? null
  const options = lists.flatMap((q) =>
    q.choices.map((c) => ({ id: q.id === listId ? c.id : null, key: newKey(), label: c.label, available: c.available, photoAssetId: c.photoAssetId, price: priceDraftOf(c.price, currency, keyOfVersion) })),
  )
  const note = stored.find((q) => q.kind === 'TEXT')
  return {
    display: display === 'PRODUCT_PAGE' || display === 'HIDDEN' ? display : 'MODAL',
    options: options.slice(0, maxOptions),
    note: note !== undefined,
    listId,
    noteId: note?.id ?? null,
  }
}

export type OptionProblem = { option: string; field: 'label' | 'duplicate' | 'price' }

// A percentage to the hundredth, as percentBps stores it (2.5% is 250).
const percentOk = (text: string) => /^\d{1,3}(\.\d{1,2})?$/.test(text.trim()) && Number(text) > 0 && Number(text) <= 100

const priceProblem = (p: PriceDraft, currency: string): boolean => {
  if (p.mode === 'PERCENT') return !percentOk(p.percent)
  const typed = [p.amount, ...Object.values(p.byVersion).filter((t) => t.trim() !== '')]
  return typeof minorOf(p.amount, currency) !== 'number' || typed.some((t) => typeof minorOf(t, currency) !== 'number') || Object.entries(p.manual).some(([c, t]) => t.trim() !== '' && typeof minorOf(t, c) !== 'number')
}

/** What would stop the save, by option and field, in the order the form shows them (U14). */
export const optionProblems = (draft: CustomiseDraft, currency: string): OptionProblem[] => {
  const seen = new Set<string>()
  return draft.options.flatMap((o): OptionProblem[] => {
    const name = o.label.trim().toLowerCase()
    const problems: OptionProblem[] = []
    if (name === '') problems.push({ option: o.key, field: 'label' })
    else if (seen.has(name)) problems.push({ option: o.key, field: 'duplicate' })
    seen.add(name)
    if (o.price && priceProblem(o.price, currency)) problems.push({ option: o.key, field: 'price' })
    return problems
  })
}

/**
 * As ProductInput.questions takes them: the options as one optional list the shopper may tick any of, and the note as a free
 * text question. `labels` are the stored names the shop doesn't show (it says "Customisation" and "Message" in the shopper's language).
 */
export const customiseInputOf = (draft: CustomiseDraft, currency: string, versionKeys: readonly string[], labels: { list: string; note: string }) => {
  const minor = (text: string, c: string) => {
    const n = minorOf(text, c)
    return typeof n === 'number' ? String(n) : null
  }
  const priceOf = (p: PriceDraft) => {
    if (p.mode === 'PERCENT') return { mode: p.mode, per: p.per, percentBps: Math.round(Number(p.percent) * 100) }
    const amounts = [{ currency, amount: minor(p.amount, currency) ?? '0' }, ...Object.entries(p.manual).flatMap(([c, t]) => (t.trim() === '' ? [] : [{ currency: c, amount: minor(t, c) ?? '0' }]))]
    const versionAmounts = Object.entries(p.byVersion).flatMap(([key, t]) => {
      const version = versionKeys.indexOf(key)
      return version === -1 || t.trim() === '' ? [] : [{ version, amounts: [{ currency, amount: minor(t, currency) ?? '0' }] }]
    })
    return { mode: p.mode, per: p.per, amounts, ...(versionAmounts.length > 0 ? { versionAmounts } : {}) }
  }
  const list =
    draft.options.length > 0
      ? [
          {
            ...(draft.listId ? { id: draft.listId } : {}),
            kind: 'CHOICE',
            label: labels.list,
            required: false,
            minPicks: 0,
            maxPicks: maxOptions,
            freePicks: 0,
            choices: draft.options.map((o) => ({ ...(o.id ? { id: o.id } : {}), label: o.label.trim(), available: o.available, maxQuantity: 1, ...(o.photoAssetId ? { photoAssetId: o.photoAssetId } : {}), ...(o.price ? { price: priceOf(o.price) } : {}) })),
          },
        ]
      : []
  const note = draft.note ? [{ ...(draft.noteId ? { id: draft.noteId } : {}), kind: 'TEXT', label: labels.note, required: false, maxLength: noteLength, multiline: true }] : []
  return [...list, ...note]
}
