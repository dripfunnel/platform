// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fill, messages } from '../../messages'
import { blankDraft, type Draft } from '../common/productDraft'
import { blankCustomise, newChoice, newQuestion } from '../common/productQuestions'
import { QuestionsSection } from './QuestionsSection'

const api = vi.hoisted(() => ({ searchProductsWithQuestions: vi.fn(), copyProductQuestions: vi.fn(), uploadPhoto: vi.fn() }))
vi.mock('../../api/productEditor', async (actual) => ({ ...(await actual<typeof import('../../api/productEditor')>()), ...api }))

// Customisation (CATALOG-DESIGN §6 U; #1827, #1903): collapsed and empty for a product without questions, where the shop
// shows them, adding each type, the 10-question limit with the message, deleting with a confirmation, and read-only.

const words = messages.editor.questions

type Copy = { productId: string; revision: number; dirty: boolean; onCopied: () => void } | null
const Harness = ({ disabled = false, start = blankDraft(), copy = null, versions = [] }: { disabled?: boolean; start?: Draft; copy?: Copy; versions?: { key: string; label: string }[] }) => {
  const [draft, setDraft] = useState(start)
  return (
    <>
      <QuestionsSection draft={draft} update={(change) => setDraft((d) => change(d))} disabled={disabled} currency="INR" manual={[]} versions={versions} copy={copy} />
      <output data-testid="count">{draft.customise.questions.length}</output>
      <output data-testid="choices">{draft.customise.questions[0]?.choices.map((c) => c.label).join(',')}</output>
      <output data-testid="photos">{draft.customise.questions[0]?.choices.map((c) => c.photoAssetId ?? '').join(',')}</output>
      <output data-testid="display">{draft.customise.display}</output>
      <output data-testid="note">{String(draft.customise.note)}</output>
    </>
  )
}
const sizes = [
  { key: 's', label: 'S' },
  { key: 'm', label: 'M' },
]
/** A list with "Yes", then a text question asked only after it: as a product saved before #1903 may hold. */
const withCondition = (): Draft => {
  const list = { ...newQuestion('CHOICE'), label: 'Wrap', choices: [newChoice('Yes')] }
  const yes = list.choices[0]
  if (!yes) throw new Error('no choice')
  const note = { ...newQuestion('TEXT'), label: 'Note', shownIf: { question: list.key, choice: yes.key } }
  return { ...blankDraft(), customise: { ...blankCustomise(), questions: [list, note] } }
}
const open = () => fireEvent.click(screen.getByRole('button', { name: new RegExp(words.title) }))
const count = () => Number(screen.getByTestId('count').textContent)

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('the questions section', () => {
  it('is collapsed with its hint for a product without questions, and adds one of each type', () => {
    render(<Harness />)
    expect(screen.getByText(words.hint)).toBeTruthy()
    open()
    expect(screen.getByText(words.explain)).toBeTruthy()
    const add = screen.getByRole('group', { name: words.add })
    fireEvent.click(within(add).getByRole('button', { name: `+ ${words.addText}` }))
    fireEvent.click(within(add).getByRole('button', { name: `+ ${words.addChoice}` }))
    fireEvent.click(within(add).getByRole('button', { name: `+ ${words.addUpload}` }))
    expect(count()).toBe(3)
  })

  it('stops at 10 questions and says so', () => {
    render(<Harness />)
    open()
    for (let i = 0; i < 10; i += 1) fireEvent.click(within(screen.getByRole('group', { name: words.add })).getByRole('button', { name: `+ ${words.addText}` }))
    expect(count()).toBe(10)
    expect(screen.queryByRole('group', { name: words.add })).toBeNull()
    expect(screen.getByText(words.limit)).toBeTruthy()
    expect((screen.getByRole('checkbox', { name: words.noteToggle }) as HTMLInputElement).disabled).toBe(true)
  })

  it('opens on where the shop shows it, the modal first, and changes it', () => {
    render(<Harness />)
    open()
    const where = screen.getByRole('group', { name: words.display })
    expect(within(where).getAllByRole('radio').map((r) => [r.parentElement?.textContent, (r as HTMLInputElement).checked])).toEqual([
      [words.displayModal + words.displayModalHint, true],
      [words.displayPage + words.displayPageHint, false],
      [words.displayHidden + words.displayHiddenHint, false],
    ])
    fireEvent.click(within(where).getByRole('radio', { name: words.displayPage }))
    expect(screen.getByTestId('display').textContent).toBe('PRODUCT_PAGE')
    fireEvent.click(within(where).getByRole('radio', { name: words.displayHidden }))
    expect(screen.getByTestId('display').textContent).toBe('HIDDEN')
  })

  it('turns the shopper’s message on and off, and the message takes one of the 10 questions', () => {
    render(<Harness />)
    open()
    const note = screen.getByRole('checkbox', { name: words.noteToggle })
    fireEvent.click(note)
    expect(screen.getByTestId('note').textContent).toBe('true')
    for (let i = 0; i < 9; i += 1) fireEvent.click(within(screen.getByRole('group', { name: words.add })).getByRole('button', { name: `+ ${words.addText}` }))
    expect(count()).toBe(9)
    expect(screen.getByText(words.limit)).toBeTruthy()
    fireEvent.click(note)
    expect(screen.getByTestId('note').textContent).toBe('false')
    expect(screen.getByRole('group', { name: words.add })).toBeTruthy()
  })

  it('deletes a question only after its confirmation', () => {
    render(<Harness />)
    open()
    fireEvent.click(within(screen.getByRole('group', { name: words.add })).getByRole('button', { name: `+ ${words.addText}` }))
    fireEvent.click(screen.getByRole('button', { name: `${words.delete}: ${words.question}` }))
    expect(count()).toBe(1)
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: words.keep }))
    expect(count()).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: `${words.delete}: ${words.question}` }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: words.deleteYes }))
    expect(count()).toBe(0)
  })

  it('reorders a list’s choices', () => {
    render(<Harness />)
    open()
    fireEvent.click(within(screen.getByRole('group', { name: words.add })).getByRole('button', { name: `+ ${words.addChoice}` }))
    fireEvent.click(screen.getByRole('button', { name: words.addChoiceRow }))
    const boxes = screen.getAllByRole('textbox', { name: words.choice })
    fireEvent.change(boxes[0] as HTMLElement, { target: { value: 'Cheese' } })
    fireEvent.change(boxes[1] as HTMLElement, { target: { value: 'Olives' } })
    fireEvent.click(screen.getByRole('button', { name: `${words.moveUp}: Olives` }))
    expect(screen.getByTestId('choices').textContent).toBe('Olives,Cheese')
  })

  it('clears a saved condition when the choice it named is removed', () => {
    render(<Harness start={withCondition()} />)
    open()
    expect(screen.getAllByRole('combobox', { name: words.onlyWhen })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: `${words.removeChoice}: Yes` }))
    expect(screen.queryByRole('combobox', { name: words.onlyWhen })).toBeNull()
  })

  describe('a choice’s photo (#1456)', () => {
    const seen = (): HTMLImageElement | null => document.querySelector('.df-question-photo img')
    const stubStore = () => {
      const asked = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response(new Blob(['x'], { type: 'image/png' })))
      vi.stubGlobal('fetch', asked)
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:choice')
      return asked
    }
    afterEach(() => vi.unstubAllGlobals())

    it('is read from the store with its headers and shown, not given to the browser as a plain address', async () => {
      const asked = stubStore()
      api.uploadPhoto.mockResolvedValueOnce({ ok: true, assetId: 'asset-wrap' })
      render(<Harness />)
      open()
      fireEvent.click(within(screen.getByRole('group', { name: words.add })).getByRole('button', { name: `+ ${words.addChoice}` }))
      fireEvent.change(screen.getByRole('textbox', { name: words.choice }), { target: { value: 'Yes, gift wrap' } })
      fireEvent.change(screen.getByLabelText(`${words.photoAdd}: Yes, gift wrap`), { target: { files: [new File(['x'], 'w.png', { type: 'image/png' })] } })
      await vi.waitFor(() => expect(seen()?.getAttribute('src')).toBe('blob:choice'))
      expect(asked).toHaveBeenCalledWith('/api/assets/asset-wrap', expect.objectContaining({ credentials: 'same-origin' }))
      expect(screen.getByLabelText(`${words.photoChange}: Yes, gift wrap`)).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: `${words.photoRemove}: Yes, gift wrap` }))
      expect(seen()).toBeNull()
      expect(screen.getByTestId('photos').textContent).toBe('')
    })

    it('shows a saved photo when the product is reopened', async () => {
      const asked = stubStore()
      const question = { ...newQuestion('CHOICE'), label: 'Gift wrap?', choices: [{ ...newChoice(), label: 'Yes', photoAssetId: 'asset-saved' }] }
      render(<Harness start={{ ...blankDraft(), customise: { ...blankCustomise(), questions: [question] } }} />)
      open()
      await vi.waitFor(() => expect(seen()?.getAttribute('src')).toBe('blob:choice'))
      expect(asked).toHaveBeenCalledWith('/api/assets/asset-saved', expect.anything())
    })
  })

  it('says when a choice’s photo can’t be added, and lets the shopper try again', async () => {
    api.uploadPhoto.mockResolvedValueOnce({ ok: false, reason: 'FILE_TYPE' })
    render(<Harness />)
    open()
    fireEvent.click(within(screen.getByRole('group', { name: words.add })).getByRole('button', { name: `+ ${words.addChoice}` }))
    const input = screen.getByLabelText(new RegExp(`^${words.photoAdd}:`)) as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File(['x'], 'x.gif', { type: 'image/gif' })] } })
    expect((await screen.findByText(words.photoFailed)).getAttribute('role')).toBe('alert')
    expect(screen.queryByText(words.photoUploading)).toBeNull()
  })

  it('keeps edits made while a choice’s photo uploads, and puts the photo on that choice even after a move', async () => {
    let finish: (value: { ok: true; assetId: string }) => void = () => undefined
    api.uploadPhoto.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
    render(<Harness />)
    open()
    fireEvent.click(within(screen.getByRole('group', { name: words.add })).getByRole('button', { name: `+ ${words.addChoice}` }))
    fireEvent.click(screen.getByRole('button', { name: words.addChoiceRow }))
    const boxes = screen.getAllByRole('textbox', { name: words.choice })
    fireEvent.change(boxes[0] as HTMLElement, { target: { value: 'Cheese' } })
    fireEvent.change(boxes[1] as HTMLElement, { target: { value: 'Olives' } })
    fireEvent.change(screen.getByLabelText(`${words.photoAdd}: Olives`), { target: { files: [new File(['x'], 'o.png', { type: 'image/png' })] } })
    // While it uploads: Olives moves up and is renamed.
    fireEvent.click(screen.getByRole('button', { name: `${words.moveUp}: Olives` }))
    fireEvent.change(screen.getAllByRole('textbox', { name: words.choice })[0] as HTMLElement, { target: { value: 'Black olives' } })
    await act(async () => finish({ ok: true, assetId: 'asset-olives' }))
    expect(screen.getByTestId('choices').textContent).toBe('Black olives,Cheese')
    expect(screen.getByTestId('photos').textContent).toBe('asset-olives,')
  })

  it('names the price’s kind for a screen reader, whichever is chosen', () => {
    render(<Harness />)
    open()
    fireEvent.click(within(screen.getByRole('group', { name: words.add })).getByRole('button', { name: `+ ${words.addText}` }))
    fireEvent.click(screen.getByRole('button', { name: `${words.priceAdd}: ${words.question}` }))
    const kind = screen.getByRole('combobox', { name: words.priceKind }) as HTMLSelectElement
    fireEvent.change(kind, { target: { value: 'PER_CHARACTER' } })
    expect(screen.getByRole('combobox', { name: words.priceKind })).toBe(kind)
  })

  describe('a price that needs fixing (#1457)', () => {
    const fixed = (currency: string) => `Type a price in ${currency}.`
    const percentage = 'Type a percentage above 0, up to 100.'
    const kind = () => screen.getByRole('combobox', { name: words.priceKind })
    const alerts = () => screen.queryAllByRole('alert').map((a) => a.textContent)
    const typePercent = (value: string) => fireEvent.change(screen.getByLabelText(words.percent), { target: { value } })
    const addTextQuestionPrice = () => {
      render(<Harness />)
      open()
      fireEvent.click(within(screen.getByRole('group', { name: words.add })).getByRole('button', { name: `+ ${words.addText}` }))
      fireEvent.change(screen.getByRole('textbox', { name: words.question }), { target: { value: 'Gift note' } })
      fireEvent.click(screen.getByRole('button', { name: `${words.priceAdd}: Gift note` }))
    }

    it('asks for a percentage, not a price, when the price is a percentage: empty, 0, 150 or text', () => {
      addTextQuestionPrice()
      fireEvent.change(kind(), { target: { value: 'PERCENT' } })
      for (const value of ['', '0', '150', 'abc']) {
        typePercent(value)
        expect(alerts()).toEqual([percentage])
      }
      typePercent('25')
      expect(alerts()).toEqual([])
    })

    it('still asks for a price in the currency for a fixed amount, empty or text', () => {
      addTextQuestionPrice()
      expect(alerts()).toEqual([fixed('INR')])
      fireEvent.change(screen.getByLabelText(fill(words.amount, { currency: 'INR' })), { target: { value: 'abc' } })
      expect(alerts()).toEqual([fixed('INR')])
    })

    it('changes the message with the price’s kind', () => {
      addTextQuestionPrice()
      expect(alerts()).toEqual([fixed('INR')])
      fireEvent.change(kind(), { target: { value: 'PERCENT' } })
      expect(alerts()).toEqual([percentage])
      fireEvent.change(kind(), { target: { value: 'PER_CHARACTER' } })
      expect(alerts()).toEqual([fixed('INR')])
      fireEvent.change(kind(), { target: { value: 'FIXED' } })
      expect(alerts()).toEqual([fixed('INR')])
    })

    it('says the same on a choice’s own price', () => {
      render(<Harness />)
      open()
      fireEvent.click(within(screen.getByRole('group', { name: words.add })).getByRole('button', { name: `+ ${words.addChoice}` }))
      fireEvent.change(screen.getByRole('textbox', { name: words.question }), { target: { value: 'Wrapping' } })
      fireEvent.change(screen.getByRole('textbox', { name: words.choice }), { target: { value: 'Yes, gift wrap' } })
      fireEvent.click(screen.getByRole('button', { name: `${words.priceAdd}: Yes, gift wrap` }))
      expect(alerts()).toEqual([fixed('INR')])
      fireEvent.change(kind(), { target: { value: 'PERCENT' } })
      expect(alerts()).toEqual([percentage])
      typePercent('150')
      expect(alerts()).toEqual([percentage])
      fireEvent.change(kind(), { target: { value: 'FIXED' } })
      expect(alerts()).toEqual([fixed('INR')])
    })
  })

  it('offers nothing to change to a seat that can’t edit', () => {
    render(<Harness disabled />)
    open()
    expect(screen.queryByRole('group', { name: words.add })).toBeNull()
  })

  it('asks every new question always and for every version, with no help text: no "Only ask when…", version ticks or help box (#1903)', () => {
    render(<Harness versions={sizes} />)
    open()
    const add = () => within(screen.getByRole('group', { name: words.add }))
    fireEvent.click(add().getByRole('button', { name: `+ ${words.addChoice}` }))
    fireEvent.click(add().getByRole('button', { name: `+ ${words.addText}` }))
    expect(screen.queryByRole('combobox', { name: words.onlyWhen })).toBeNull()
    expect(screen.queryByRole('group', { name: words.versions })).toBeNull()
    expect(screen.queryByRole('textbox', { name: words.help })).toBeNull()
  })

  it('shows help text saved earlier so it can be cleared, and hides the box once it is empty', () => {
    const helped = { ...newQuestion('TEXT'), label: 'Note', help: 'Up to two words' }
    render(<Harness start={{ ...blankDraft(), customise: { ...blankCustomise(), questions: [helped] } }} />)
    open()
    fireEvent.change(screen.getByRole('textbox', { name: words.help }), { target: { value: '' } })
    expect(screen.queryByRole('textbox', { name: words.help })).toBeNull()
  })

  it('shows a saved condition so it can be taken off, and a move that would point it down clears it', () => {
    render(<Harness start={withCondition()} />)
    open()
    const condition = screen.getByRole('combobox', { name: words.onlyWhen }) as HTMLSelectElement
    expect(condition.value).not.toBe('')
    fireEvent.change(condition, { target: { value: '' } })
    expect(screen.queryByRole('combobox', { name: words.onlyWhen })).toBeNull()
    cleanup()
    render(<Harness start={withCondition()} />)
    open()
    fireEvent.click(screen.getAllByRole('button', { name: `${words.moveUp}: Note` })[0] as HTMLElement)
    expect(screen.queryByRole('combobox', { name: words.onlyWhen })).toBeNull()
  })

  it('shows a saved version limit so it can be taken off, and hides it once every version is ticked', () => {
    const start = blankDraft()
    const limited = { ...newQuestion('TEXT'), label: 'Note', versions: ['s'] }
    render(<Harness versions={sizes} start={{ ...start, customise: { ...blankCustomise(), questions: [limited] } }} />)
    open()
    const group = screen.getByRole('group', { name: words.versions })
    fireEvent.click(within(group).getByRole('checkbox', { name: 'M' }))
    expect(screen.queryByRole('group', { name: words.versions })).toBeNull()
  })
})

describe('Copy questions from another product (U12)', () => {
  const copy = { productId: 'p-mine', revision: 4, dirty: false, onCopied: vi.fn() }
  const search = async () => {
    fireEvent.click(screen.getByRole('button', { name: words.copy }))
    return screen.findByRole('button', { name: new RegExp('Birthday cake') }, { timeout: 2000 })
  }

  it('searches products with questions, confirms what it replaces, copies and says what couldn’t come', async () => {
    api.searchProductsWithQuestions.mockResolvedValue([{ id: 'p-cake', name: 'Birthday cake', questionCount: 4 }, { id: 'p-mine', name: 'This one', questionCount: 1 }])
    api.copyProductQuestions.mockResolvedValue({ product: { id: 'p-mine', revision: 5 }, droppedAmounts: 2, droppedVersionLimits: 0, droppedPhotos: 1 })
    render(<Harness copy={copy} />)
    open()
    fireEvent.click(await search())
    expect(screen.queryByRole('button', { name: /This one/ })).toBeNull()
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/This product has none yet/)).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: words.copyYes }))
    expect(api.copyProductQuestions).toHaveBeenCalledWith('p-cake', 'p-mine', 4)
    expect(await screen.findByText(/2 amounts and 0 version limits/)).toBeTruthy()
    expect(copy.onCopied).toHaveBeenCalled()
  })

  it('says when the search or the copy fails, and keeps the questions', async () => {
    api.searchProductsWithQuestions.mockRejectedValueOnce(new Error('down'))
    render(<Harness copy={copy} />)
    open()
    fireEvent.click(screen.getByRole('button', { name: words.copy }))
    expect(await screen.findByText(words.copySearchFailed, undefined, { timeout: 2000 })).toBeTruthy()
    api.searchProductsWithQuestions.mockResolvedValue([{ id: 'p-cake', name: 'Birthday cake', questionCount: 4 }])
    api.copyProductQuestions.mockRejectedValue(new Error('down'))
    fireEvent.change(screen.getByRole('textbox', { name: words.copySearch }), { target: { value: 'cake' } })
    fireEvent.click(await screen.findByRole('button', { name: /Birthday cake/ }, { timeout: 2000 }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: words.copyYes }))
    expect(await within(screen.getByRole('dialog')).findByText(words.copyFailed)).toBeTruthy()
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: words.keep }))
    expect(count()).toBe(0)
  })

  it('waits for unsaved changes, and offers nothing to a seat that can’t edit', () => {
    const { unmount } = render(<Harness copy={{ ...copy, dirty: true }} />)
    open()
    expect(screen.getByText(new RegExp(words.copySave))).toBeTruthy()
    unmount()
    render(<Harness copy={copy} disabled />)
    open()
    expect(screen.queryByRole('button', { name: words.copy })).toBeNull()
  })
})
