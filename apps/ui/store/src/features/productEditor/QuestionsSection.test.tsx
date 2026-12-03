// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fill, messages } from '../../messages'
import { blankDraft, type Draft } from '../common/productDraft'
import { newOption } from '../common/productQuestions'
import { QuestionsSection } from './QuestionsSection'

const api = vi.hoisted(() => ({ searchProductsWithQuestions: vi.fn(), copyProductQuestions: vi.fn(), uploadPhoto: vi.fn() }))
vi.mock('../../api/productEditor', async (actual) => ({ ...(await actual<typeof import('../../api/productEditor')>()), ...api }))

// Customisation (CATALOG-DESIGN §6 U; #1827): collapsed and empty for a product without options, then where the shop shows
// it, options with a price and a photo, the note, copying from another product, and read-only for a seat that can't edit.

const words = messages.editor.questions

type Copy = { productId: string; revision: number; dirty: boolean; onCopied: () => void } | null
const Harness = ({ disabled = false, start = blankDraft(), copy = null }: { disabled?: boolean; start?: Draft; copy?: Copy }) => {
  const [draft, setDraft] = useState(start)
  return (
    <>
      <QuestionsSection draft={draft} update={(change) => setDraft((d) => change(d))} disabled={disabled} currency="INR" manual={[]} versions={[]} copy={copy} />
      <output data-testid="options">{draft.customise.options.map((o) => o.label).join(',')}</output>
      <output data-testid="photos">{draft.customise.options.map((o) => o.photoAssetId ?? '').join(',')}</output>
      <output data-testid="display">{draft.customise.display}</output>
      <output data-testid="note">{String(draft.customise.note)}</output>
    </>
  )
}
const open = () => fireEvent.click(screen.getByRole('button', { name: new RegExp(words.title) }))
const out = (id: string) => screen.getByTestId(id).textContent
const addOption = (label: string) => {
  fireEvent.click(screen.getByRole('button', { name: words.addOption }))
  const boxes = screen.getAllByRole('textbox', { name: words.option })
  fireEvent.change(boxes.at(-1) as HTMLElement, { target: { value: label } })
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('Customisation in the product editor', () => {
  it('is collapsed with its hint for a product without options, and opens on where the shop shows it, the modal first', () => {
    render(<Harness />)
    expect(screen.getByText(words.hint)).toBeTruthy()
    open()
    expect(screen.getByText(words.explain)).toBeTruthy()
    const where = screen.getByRole('group', { name: words.display })
    expect(within(where).getAllByRole('radio').map((r) => [r.parentElement?.textContent, (r as HTMLInputElement).checked, r.getAttribute('aria-describedby') && document.getElementById(r.getAttribute('aria-describedby') ?? '')?.textContent])).toEqual([
      [words.displayModal + words.displayModalHint, true, words.displayModalHint],
      [words.displayPage + words.displayPageHint, false, words.displayPageHint],
      [words.displayHidden + words.displayHiddenHint, false, words.displayHiddenHint],
    ])
    fireEvent.click(within(where).getByRole('radio', { name: words.displayPage }))
    expect(out('display')).toBe('PRODUCT_PAGE')
    fireEvent.click(within(where).getByRole('radio', { name: words.displayHidden }))
    expect(out('display')).toBe('HIDDEN')
  })

  it('adds, names, reorders and removes options, with no question to write', () => {
    render(<Harness />)
    open()
    expect(screen.queryByRole('textbox', { name: /Question/ })).toBeNull()
    addOption('Gift wrap')
    addOption('Flowers')
    expect(out('options')).toBe('Gift wrap,Flowers')
    fireEvent.click(screen.getByRole('button', { name: `${words.moveUp}: Flowers` }))
    expect(out('options')).toBe('Flowers,Gift wrap')
    fireEvent.click(screen.getByRole('button', { name: `${words.removeOption}: Flowers` }))
    expect(out('options')).toBe('Gift wrap')
  })

  it('stops at 50 options and says so', () => {
    render(<Harness start={{ ...blankDraft(), customise: { ...blankDraft().customise, options: Array.from({ length: 50 }, (_, i) => newOption(`O${i}`)) } }} />)
    open()
    expect(screen.queryByRole('button', { name: words.addOption })).toBeNull()
    expect(screen.getByText(words.optionLimit)).toBeTruthy()
  })

  it('says when an option has no name or the name of another', () => {
    render(<Harness />)
    open()
    fireEvent.click(screen.getByRole('button', { name: words.addOption }))
    expect(screen.getByText(words.optionLabelRequired).getAttribute('role')).toBe('alert')
    fireEvent.change(screen.getByRole('textbox', { name: words.option }), { target: { value: 'Gift wrap' } })
    addOption('gift wrap')
    expect(screen.getByText(words.optionDuplicate)).toBeTruthy()
  })

  it('turns the shopper’s note on and off', () => {
    render(<Harness />)
    open()
    const note = screen.getByRole('checkbox', { name: words.noteToggle })
    fireEvent.click(note)
    expect(out('note')).toBe('true')
    fireEvent.click(note)
    expect(out('note')).toBe('false')
  })

  describe('an option’s price (#1457)', () => {
    const kind = () => screen.getByRole('combobox', { name: words.priceKind })
    const alerts = () => screen.queryAllByRole('alert').map((a) => a.textContent)

    it('asks for a price in the currency, or a percentage when the price is one', () => {
      render(<Harness />)
      open()
      addOption('Gift wrap')
      fireEvent.click(screen.getByRole('button', { name: `${words.priceAdd}: Gift wrap` }))
      expect(alerts()).toEqual(['Type a price in INR.'])
      fireEvent.change(screen.getByLabelText(fill(words.amount, { currency: 'INR' })), { target: { value: '49' } })
      expect(alerts()).toEqual([])
      fireEvent.change(kind(), { target: { value: 'PERCENT' } })
      for (const value of ['', '0', '150', 'abc']) {
        fireEvent.change(screen.getByLabelText(words.percent), { target: { value } })
        expect(alerts()).toEqual(['Type a percentage above 0, up to 100.'])
      }
      expect([...(kind() as HTMLSelectElement).options].map((o) => o.value)).toEqual(['FIXED', 'PERCENT'])
    })
  })

  describe('an option’s photo (#1456)', () => {
    const seen = (): HTMLImageElement | null => document.querySelector('.df-question-photo img')
    afterEach(() => vi.unstubAllGlobals())

    it('is read from the store with its headers and shown, and can be removed', async () => {
      const asked = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response(new Blob(['x'], { type: 'image/png' })))
      vi.stubGlobal('fetch', asked)
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:option')
      api.uploadPhoto.mockResolvedValueOnce({ ok: true, assetId: 'asset-wrap' })
      render(<Harness />)
      open()
      addOption('Gift wrap')
      fireEvent.change(screen.getByLabelText(`${words.photoAdd}: Gift wrap`), { target: { files: [new File(['x'], 'w.png', { type: 'image/png' })] } })
      await vi.waitFor(() => expect(seen()?.getAttribute('src')).toBe('blob:option'))
      expect(asked).toHaveBeenCalledWith('/api/assets/asset-wrap', expect.objectContaining({ credentials: 'same-origin' }))
      expect(screen.getByLabelText(`${words.photoChange}: Gift wrap`)).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: `${words.photoRemove}: Gift wrap` }))
      expect(seen()).toBeNull()
      expect(out('photos')).toBe('')
    })

    it('says when it can’t be added', async () => {
      api.uploadPhoto.mockResolvedValueOnce({ ok: false, reason: 'FILE_TYPE' })
      render(<Harness />)
      open()
      addOption('Gift wrap')
      fireEvent.change(screen.getByLabelText(`${words.photoAdd}: Gift wrap`), { target: { files: [new File(['x'], 'x.gif', { type: 'image/gif' })] } })
      expect((await screen.findByText(words.photoFailed)).getAttribute('role')).toBe('alert')
    })

    it('lands on its option even after a move and a rename while it uploads', async () => {
      let finish: (value: { ok: true; assetId: string }) => void = () => undefined
      api.uploadPhoto.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
      render(<Harness />)
      open()
      addOption('Gift wrap')
      addOption('Flowers')
      fireEvent.change(screen.getByLabelText(`${words.photoAdd}: Flowers`), { target: { files: [new File(['x'], 'f.png', { type: 'image/png' })] } })
      fireEvent.click(screen.getByRole('button', { name: `${words.moveUp}: Flowers` }))
      fireEvent.change(screen.getAllByRole('textbox', { name: words.option })[0] as HTMLElement, { target: { value: 'Roses' } })
      await act(async () => finish({ ok: true, assetId: 'asset-roses' }))
      expect(out('options')).toBe('Roses,Gift wrap')
      expect(out('photos')).toBe('asset-roses,')
    })
  })

  it('offers nothing to change to a seat that can’t edit', () => {
    render(<Harness disabled start={{ ...blankDraft(), customise: { ...blankDraft().customise, options: [newOption('Gift wrap')] } }} />)
    open()
    expect(screen.queryByRole('button', { name: words.addOption })).toBeNull()
    expect(screen.queryByRole('button', { name: new RegExp(words.removeOption) })).toBeNull()
    expect(screen.getByRole('group', { name: words.display }).hasAttribute('disabled')).toBe(true)
    expect((screen.getByRole('checkbox', { name: words.noteToggle }) as HTMLInputElement).disabled).toBe(true)
  })
})

describe('Copy options from another product (U12)', () => {
  const copy = { productId: 'p-mine', revision: 4, dirty: false, onCopied: vi.fn() }
  const search = async () => {
    fireEvent.click(screen.getByRole('button', { name: words.copy }))
    return screen.findByRole('button', { name: 'Birthday cake' }, { timeout: 2000 })
  }

  it('searches products with options, confirms what it replaces, copies and says what couldn’t come', async () => {
    api.searchProductsWithQuestions.mockResolvedValue([{ id: 'p-cake', name: 'Birthday cake', questionCount: 2 }, { id: 'p-mine', name: 'This one', questionCount: 1 }])
    api.copyProductQuestions.mockResolvedValue({ product: { id: 'p-mine', revision: 5 }, droppedAmounts: 2, droppedVersionLimits: 0, droppedPhotos: 1 })
    render(<Harness copy={copy} />)
    open()
    fireEvent.click(await search())
    expect(screen.queryByRole('button', { name: 'This one' })).toBeNull()
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/This product has none yet/)).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: words.copyYes }))
    expect(api.copyProductQuestions).toHaveBeenCalledWith('p-cake', 'p-mine', 4)
    expect(await screen.findByText(/2 amounts for versions this product doesn’t have, 1 photos/)).toBeTruthy()
    expect(copy.onCopied).toHaveBeenCalled()
  })

  it('says it replaces this product’s options when it has some, and says when the search or the copy fails', async () => {
    api.searchProductsWithQuestions.mockRejectedValueOnce(new Error('down'))
    render(<Harness copy={copy} start={{ ...blankDraft(), customise: { ...blankDraft().customise, note: true } }} />)
    open()
    fireEvent.click(screen.getByRole('button', { name: words.copy }))
    expect(await screen.findByText(words.copySearchFailed, undefined, { timeout: 2000 })).toBeTruthy()
    api.searchProductsWithQuestions.mockResolvedValue([{ id: 'p-cake', name: 'Birthday cake', questionCount: 2 }])
    api.copyProductQuestions.mockRejectedValue(new Error('down'))
    fireEvent.change(screen.getByRole('textbox', { name: words.copySearch }), { target: { value: 'cake' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Birthday cake' }, { timeout: 2000 }))
    expect(within(screen.getByRole('dialog')).getByText(/This replaces this product’s options/)).toBeTruthy()
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: words.copyYes }))
    expect(await within(screen.getByRole('dialog')).findByText(words.copyFailed)).toBeTruthy()
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: words.keep }))
    expect(out('note')).toBe('true')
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
