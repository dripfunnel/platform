import { describe, expect, it } from 'vitest'
import { blankCustomise, customiseDraftOf, customiseInputOf, newOption, newPrice, optionProblems, type StoredQuestion } from './productQuestions'

// Customisation in the editor (CATALOG-DESIGN §6 U; #1827): read from the Store API's questions, checked as the form shows
// it, and sent back as one optional choice list and a free note.

const price = (amount: string, more: Record<string, unknown> = {}) => ({ mode: 'FIXED', per: 'ITEM', percentBps: null, amounts: [{ currency: 'INR', amount }], versionAmounts: [], ...more })
const stored: StoredQuestion[] = [
  { id: 'q1', kind: 'CHOICE', choices: [{ id: 'c1', label: 'Gift wrap', photoAssetId: 'a1', available: true, price: price('4900', { versionAmounts: [{ versionId: 'v2', amounts: [{ currency: 'INR', amount: '7000' }] }] }) }] },
  { id: 'q2', kind: 'TEXT', choices: [] },
  { id: 'q3', kind: 'CHOICE', choices: [{ id: 'c3', label: 'Flowers', photoAssetId: null, available: false, price: null }] },
  { id: 'q4', kind: 'UPLOAD', choices: [] },
]
const versionKeyOf = (id: string) => ({ v1: 'small', v2: 'large' })[id] ?? null
const labels = { list: 'Customisation', note: 'Note' }

describe('Customisation in the editor (#1827)', () => {
  it('reads every choice list’s choices as options, a text question as the note, and leaves photo questions out', () => {
    const draft = customiseDraftOf(stored, 'PRODUCT_PAGE', 'INR', versionKeyOf)
    expect(draft).toMatchObject({ display: 'PRODUCT_PAGE', note: true, listId: 'q1', noteId: 'q2' })
    expect(draft.options.map((o) => [o.id, o.label, o.available, o.photoAssetId])).toEqual([
      ['c1', 'Gift wrap', true, 'a1'],
      // Another list's choice can't move into the kept list by id: it is saved as a new option.
      [null, 'Flowers', false, null],
    ])
    expect(draft.options[0]?.price).toMatchObject({ mode: 'FIXED', amount: '49.00', byVersion: { large: '70.00' } })
    expect(customiseDraftOf([], 'SIDEWAYS', 'INR', versionKeyOf)).toEqual(blankCustomise())
  })

  it('sends the options as one optional list the shopper may tick any of, and the note as a free text of 500 characters', () => {
    const draft = customiseDraftOf(stored, 'MODAL', 'INR', versionKeyOf)
    expect(customiseInputOf(draft, 'INR', ['small', 'large'], labels)).toEqual([
      {
        id: 'q1',
        kind: 'CHOICE',
        label: 'Customisation',
        required: false,
        minPicks: 0,
        maxPicks: 50,
        freePicks: 0,
        choices: [
          { id: 'c1', label: 'Gift wrap', available: true, maxQuantity: 1, photoAssetId: 'a1', price: { mode: 'FIXED', per: 'ITEM', amounts: [{ currency: 'INR', amount: '4900' }], versionAmounts: [{ version: 1, amounts: [{ currency: 'INR', amount: '7000' }] }] } },
          { label: 'Flowers', available: false, maxQuantity: 1 },
        ],
      },
      { id: 'q2', kind: 'TEXT', label: 'Note', required: false, maxLength: 500, multiline: true },
    ])
    expect(customiseInputOf({ ...draft, options: [] }, 'INR', ['small'], labels)).toEqual([{ id: 'q2', kind: 'TEXT', label: 'Note', required: false, maxLength: 500, multiline: true }])
    expect(customiseInputOf({ ...draft, note: false, options: [] }, 'INR', ['small'], labels)).toEqual([])
  })

  it('stops the save for an option with no name, a name used twice, or a price that isn’t one', () => {
    const named = newOption('Gift wrap')
    const twice = newOption('gift wrap ')
    const blank = newOption()
    const badPrice = { ...newOption('Flowers'), price: { ...newPrice(), amount: 'lots' } }
    const badPercent = { ...newOption('Card'), price: { ...newPrice(), mode: 'PERCENT' as const, percent: '150' } }
    const problems = optionProblems({ ...blankCustomise(), options: [named, twice, blank, badPrice, badPercent] }, 'INR')
    expect(problems).toEqual([
      { option: twice.key, field: 'duplicate' },
      { option: blank.key, field: 'label' },
      { option: badPrice.key, field: 'price' },
      { option: badPercent.key, field: 'price' },
    ])
  })
})
