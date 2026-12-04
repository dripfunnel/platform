// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cartOf, line, line as line_, usd } from '../../test/cart'
import { later, Provided, shopAnswering } from '../../test/shop'
import { EditAnswers, LineAnswers } from '../cart/answers'
import { AddToCart, BuyNow } from '../cart/buttons'
import { viewCart } from '../cart/cart'
import { createShopClient } from '../platform/api/client'
import { storedShopState } from '../platform/api/tokens'
import { moneySchema } from '../pricing/money'
import { rememberQuestions, type Question } from '../products/questions'
import { rootOf } from './element'

// The customisation modal (storefront ARCHITECTURE §3.5; #1372): opened by Add to cart and Buy now for a product with
// questions, its total the Shop API's quote, sealed in a closed root; Edit on a customised cart line.

beforeAll(() => {
  // happy-dom has no top layer; showModal marks the dialog open, as a browser does.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

/** Queries inside the modal's dialog, in its closed root, once it has rendered (only core's own tests can reach it). */
const inside = () => {
  const host = document.querySelector('df-sealed[data-df-sealed="customise"]')
  const dialog = host && rootOf(host)?.querySelector('dialog')
  if (!dialog?.querySelector('h2')) throw new Error('No customise dialog yet.')
  return within(dialog as HTMLElement)
}

const choice = (id: string, label: string, amount: number | null, available = true) => ({ id, label, available, maxQuantity: 2, photoUrl: null, price: { mode: 'FIXED' as const, per: 'ITEM' as const, percentBps: null, amount: amount === null ? null : moneySchema.parse(usd(amount)) } })
const base = { help: null, required: false, minPicks: 0, maxPicks: 1, freePicks: 0, maxLength: 100, multiline: false, example: null, accept: 'IMAGE' as const, maxFiles: 1, versionIds: null, shownIf: null, price: null, choices: [] }
const questions: Question[] = [
  { ...base, id: 'q-wrap', kind: 'CHOICE', label: 'Gift wrap', choices: [choice('c-yes', 'Yes', 500), choice('c-gold', 'Gold foil', null)] },
  { ...base, id: 'q-note', kind: 'TEXT', label: 'Note', required: true, maxLength: 20, example: 'Happy birthday', shownIf: { questionId: 'q-wrap', choiceId: 'c-yes' } },
]
const quote = (total: number, problems: { questionId: string; reason: string }[] = []) => ({ data: { customisationQuote: { unitPrice: usd(total), lineTotal: usd(total), problems: problems.map((p) => ({ ...p, choiceId: null })) } } })

const client = () => createShopClient({ state: storedShopState })
// The studio frame's session path, as the frame's own script address would give it (AI-STUDIO §3 step 6).
vi.mock('../platform/render/studio', async (actual) => ({ ...(await actual<object>()), studioBasePath: () => '/__studio/abcdefghijklmnopqrstuv/' }))

describe('the customisation modal', () => {
  it('opens from Add to cart for a product with questions, shows the Shop API’s total, asks a condition’s question once its choice is picked, and adds with the answers', async () => {
    rememberQuestions({ id: 'p1', name: 'Mug', versionIds: ['v-q'], questions })
    const asked = shopAnswering((a) => {
      if (a.query.includes('customisationQuote')) {
        const answers = (a.variables['answers'] as unknown[]) ?? []
        return answers.length === 0 ? quote(2800) : answers.length === 1 ? quote(3300, [{ questionId: 'q-note', reason: 'REQUIRED' }]) : quote(3300)
      }
      return { data: { addToCart: { cartToken: 't', cart: cartOf([line('v-q', 1)]) } } }
    })
    const done = vi.fn()
    render(
      <Provided client={client()}>
        <AddToCart versionId="v-q" onDone={done}>
          Add
        </AddToCart>
      </Provided>,
    )
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
    const modal = await waitFor(() => inside())
    expect(modal.getByRole('heading', { name: 'Customise before adding Mug' })).toBeTruthy()
    expect(await modal.findByText('$28.00')).toBeTruthy()
    // An extra not sold in the cart's currency can't be picked.
    expect(modal.getByRole('option', { name: /Gold foil/ })).toHaveProperty('disabled', true)
    expect(modal.queryByRole('textbox', { name: 'Note' })).toBeNull()
    await act(async () => void fireEvent.change(modal.getByRole('combobox', { name: 'Gift wrap' }), { target: { value: 'c-yes' } }))
    expect(modal.getByRole('textbox', { name: 'Note' })).toBeTruthy()
    // Confirming with the required note empty names what's missing, and adds nothing.
    await waitFor(() => expect(modal.getByText('$33.00')).toBeTruthy())
    await act(async () => void fireEvent.click(modal.getByRole('button', { name: 'Add to cart' })))
    expect(modal.getByText('Answer this question.')).toBeTruthy()
    // The problem is on the control itself, described by the words under the question.
    const note = modal.getByRole('textbox', { name: 'Note' })
    expect(note.getAttribute('aria-invalid')).toBe('true')
    const about = (note.getRootNode() as ShadowRoot).getElementById(note.getAttribute('aria-describedby') ?? '')
    expect(about?.textContent).toContain('Answer this question.')
    expect(note.closest('fieldset')?.hasAttribute('aria-invalid')).toBe(false)
    expect(asked.some((a) => a.query.includes('addToCart'))).toBe(false)
    await act(async () => void fireEvent.change(modal.getByRole('textbox', { name: 'Note' }), { target: { value: '<b>Asha</b>' } }))
    await waitFor(() => expect(asked.filter((a) => a.query.includes('customisationQuote')).at(-1)?.variables['answers']).toHaveLength(2))
    await waitFor(() => expect(modal.queryByText('Answer this question.')).toBeNull())
    await act(async () => void fireEvent.click(modal.getByRole('button', { name: 'Add to cart' })))
    const add = asked.find((a) => a.query.includes('addToCart'))
    expect(add?.variables).toMatchObject({ versionId: 'v-q', quantity: 1, answers: [{ questionId: 'q-wrap', choices: [{ choiceId: 'c-yes', quantity: 1 }] }, { questionId: 'q-note', text: '<b>Asha</b>' }] })
    expect(done).toHaveBeenCalledWith(true)
    expect(document.querySelector('df-sealed[data-df-sealed="customise"]')).toBeNull()
  })

  it('adds a product without questions directly, as before, and loads no modal', async () => {
    const asked = shopAnswering(() => ({ data: { addToCart: { cartToken: 't', cart: cartOf([line('v-plain', 1)]) } } }))
    render(
      <Provided client={client()}>
        <AddToCart versionId="v-plain">Add</AddToCart>
      </Provided>,
    )
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
    expect(asked.map((a) => a.variables)).toEqual([{ versionId: 'v-plain', quantity: 1, gift: null }])
    expect(document.querySelector('df-sealed[data-df-sealed="customise"]')).toBeNull()
  })

  it('goes on to checkout from Buy now once the answers are added', async () => {
    rememberQuestions({ id: 'p2', name: 'Cap', versionIds: ['v-b'], questions: [{ ...base, id: 'q-x', kind: 'TEXT', label: 'Initials' }] })
    const assign = vi.fn()
    vi.stubGlobal('location', { ...location, pathname: '/products/cap/', origin: location.origin, assign })
    shopAnswering((a) => (a.query.includes('customisationQuote') ? quote(1500) : { data: { addToCart: { cartToken: 't', cart: cartOf([line('v-b', 1)]) } } }))
    render(
      <Provided client={client()}>
        <BuyNow versionId="v-b">Buy now</BuyNow>
      </Provided>,
    )
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Buy now' })))
    const modal = await waitFor(() => inside())
    await modal.findByText('$15.00')
    await act(async () => void fireEvent.click(modal.getByRole('button', { name: 'Buy now' })))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/checkout/'))
  })

  it('says plainly why the cart refused, and closes on Cancel with nothing added', async () => {
    rememberQuestions({ id: 'p3', name: 'Tote', versionIds: ['v-r'], questions: [{ ...base, id: 'q-y', kind: 'TEXT', label: 'Name' }] })
    shopAnswering((a) => (a.query.includes('customisationQuote') ? quote(900) : { errors: [{ message: 'refused', extensions: { code: 'TOO_MANY_UPLOADS' } }] }))
    render(
      <Provided client={client()}>
        <AddToCart versionId="v-r">Add</AddToCart>
      </Provided>,
    )
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
    const modal = await waitFor(() => inside())
    await modal.findByText('$9.00')
    await act(async () => void fireEvent.click(modal.getByRole('button', { name: 'Add to cart' })))
    expect(await modal.findByText(/already holds 50 files/)).toBeTruthy()
    await act(async () => void fireEvent.click(modal.getByRole('button', { name: 'Cancel' })))
    expect(document.querySelector('df-sealed[data-df-sealed="customise"]')).toBeNull()
  })
})

describe('a customised cart line', () => {
  const customised = viewCart(
    cartOf([
      {
        ...line('v-q', 1),
        id: 'line-1',
        problem: null,
        answers: [{ questionId: 'q-wrap', question: 'Gift wrap', kind: 'CHOICE', text: null, per: 'ITEM', amount: usd(500), choices: [{ choiceId: 'c-yes', label: 'Yes', quantity: 1, free: 0 }], uploads: [] }],
      } as ReturnType<typeof line>,
    ]) as never,
  ).lines[0]

  it('shows its answers with each extra, and Edit reopens the modal filled in and saves through updateCartLineAnswers', async () => {
    if (!customised) throw new Error('no line')
    const asked = shopAnswering((a) => {
      if (a.query.includes('query Questions')) return { data: { product: { name: 'Mug', questions: questions.map((q) => ({ ...q, choices: q.choices.map((c) => ({ ...c, photo: null })) })) } } }
      if (a.query.includes('customisationQuote')) return quote(3300)
      return { data: { updateCartLineAnswers: { cartToken: null, cart: cartOf([line('v-q', 1)]) } } }
    })
    render(
      <Provided client={client()}>
        <LineAnswers line={customised} />
        <EditAnswers line={customised} />
      </Provided>,
    )
    // Loaded with their own chunk, only for a line that has answers.
    expect(await screen.findByText('Gift wrap')).toBeTruthy()
    expect(screen.getByText('Yes')).toBeTruthy()
    expect(screen.getByText('+$5.00')).toBeTruthy()
    // No <dd>, whose default indent pushed each answer right of its question (#1903).
    expect(screen.getByRole('group', { name: 'Your choices' }).querySelector('dl, dd')).toBeNull()
    await act(async () => void fireEvent.click(await screen.findByRole('button', { name: 'Edit your choices for Organic Cotton Tee' })))
    const modal = await waitFor(() => inside())
    expect(modal.getByRole('heading', { name: 'Change your choices for Mug' })).toBeTruthy()
    expect(modal.getByRole('combobox', { name: 'Gift wrap' })).toHaveProperty('value', 'c-yes')
    await act(async () => void fireEvent.change(modal.getByRole('textbox', { name: 'Note' }), { target: { value: 'Hi' } }))
    await modal.findByText('$33.00')
    await waitFor(() => expect(asked.filter((a) => a.query.includes('customisationQuote')).at(-1)?.variables['answers']).toHaveLength(2))
    await act(async () => void fireEvent.click(modal.getByRole('button', { name: 'Save changes' })))
    expect(asked.find((a) => a.query.includes('updateCartLineAnswers'))?.variables).toEqual({ lineId: 'line-1', answers: [{ questionId: 'q-wrap', choices: [{ choiceId: 'c-yes', quantity: 1 }] }, { questionId: 'q-note', text: 'Hi' }] })
  })

  it('offers "Check your choices" on a line whose answers no longer fit, and nothing on a plain line', async () => {
    if (!customised) throw new Error('no line')
    const plain = viewCart(cartOf([line('v-p', 1)]) as never).lines[0]
    if (!plain) throw new Error('no line')
    render(
      <Provided client={client()}>
        <EditAnswers line={{ ...customised, problem: 'check_answers' }} />
        <EditAnswers line={plain} />
      </Provided>,
    )
    expect((await screen.findByRole('button')).textContent).toBe('Check your choices')
    expect(screen.getAllByRole('button')).toHaveLength(1)
  })
})

describe('the modal’s rules and refusals', () => {
  it('counts a text answer’s characters, shows an upload’s refusal plainly, and removes it', async () => {
    rememberQuestions({ id: 'p4', name: 'Frame', versionIds: ['v-u'], questions: [{ ...base, id: 'q-t', kind: 'TEXT', label: 'Caption', maxLength: 30, price: { mode: 'FIXED', per: 'ITEM', percentBps: null, amount: moneySchema.parse(usd(300)) } }, { ...base, id: 'q-u', kind: 'UPLOAD', label: 'Your photo' }] })
    shopAnswering(() => quote(4000))
    class Refusing {
      upload = { onprogress: null }
      onload: (() => void) | null = null
      onerror = null
      status = 413
      responseText = JSON.stringify({ errors: [{ extensions: { code: 'FILE_TOO_LARGE' } }] })
      open() {}
      setRequestHeader() {}
      send() {
        this.onload?.()
      }
    }
    vi.stubGlobal('XMLHttpRequest', Refusing)
    render(
      <Provided client={client()}>
        <AddToCart versionId="v-u">Add</AddToCart>
      </Provided>,
    )
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
    const modal = await waitFor(() => inside())
    await act(async () => void fireEvent.change(modal.getByRole('textbox', { name: 'Caption' }), { target: { value: 'Asha’s 30th' } }))
    expect(modal.getByText('11 / 30')).toBeTruthy()
    // The question's own price sits beside its name, not under the box (#1903).
    expect(modal.getByRole('group', { name: /Caption/ }).querySelector('legend')?.textContent).toContain('Caption +$3.00')
    const input = modal.getByText('Add a photo').closest('label')?.querySelector('input') as HTMLInputElement
    await act(async () => void fireEvent.change(input, { target: { files: [new File(['x'], 'big.jpg', { type: 'image/jpeg' })] } }))
    expect(await modal.findByText('That file is over 10 MB. Choose a smaller one.')).toBeTruthy()
    await act(async () => void fireEvent.click(modal.getByRole('button', { name: 'Remove big.jpg' })))
    expect(modal.queryByText('big.jpg')).toBeNull()
  })

  it('says so when the total can’t be worked out at confirm, and adds nothing', async () => {
    rememberQuestions({ id: 'p5', name: 'Bowl', versionIds: ['v-f'], questions: [{ ...base, id: 'q-f', kind: 'TEXT', label: 'Glaze' }] })
    const asked = shopAnswering(() => ({ errors: [{ message: 'down', extensions: { code: 'INTERNAL' } }] }))
    render(
      <Provided client={client()}>
        <AddToCart versionId="v-f">Add</AddToCart>
      </Provided>,
    )
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
    const modal = await waitFor(() => inside())
    await act(async () => void fireEvent.click(modal.getByRole('button', { name: 'Add to cart' })))
    expect(await modal.findByText('We couldn’t add it. Try again.')).toBeTruthy()
    expect(asked.some((a) => a.query.includes('addToCart'))).toBe(false)
  })

  it('says a problem no question on screen can show, rather than nothing, and adds nothing', async () => {
    rememberQuestions({ id: 'p6', name: 'Plate', versionIds: ['v-l'], questions: [{ ...base, id: 'q-l', kind: 'TEXT', label: 'Initials' }] })
    const asked = shopAnswering((a) => (a.query.includes('customisationQuote') ? quote(2000, [{ questionId: null as unknown as string, reason: 'CHOICE_UNAVAILABLE' }]) : { data: { addToCart: { cartToken: 't', cart: cartOf([line('v-l', 1)]) } } }))
    render(
      <Provided client={client()}>
        <AddToCart versionId="v-l">Add</AddToCart>
      </Provided>,
    )
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
    const modal = await waitFor(() => inside())
    await act(async () => void fireEvent.click(modal.getByRole('button', { name: 'Add to cart' })))
    expect(await modal.findByText('This isn’t available right now.')).toBeTruthy()
    expect(asked.some((a) => a.query.includes('addToCart'))).toBe(false)
  })

  it('shows why when the cart refuses the answers (ANSWERS_INVALID), from a fresh quote', async () => {
    rememberQuestions({ id: 'p7', name: 'Cup', versionIds: ['v-c'], questions: [{ ...base, id: 'q-c', kind: 'TEXT', label: 'Name' }] })
    let refused = false
    shopAnswering((a) => {
      if (a.query.includes('customisationQuote')) return refused ? quote(2000, [{ questionId: 'gone', reason: 'TEXT_TOO_LONG' }]) : quote(2000)
      refused = true
      return { errors: [{ message: 'no', extensions: { code: 'ANSWERS_INVALID' } }] }
    })
    render(
      <Provided client={client()}>
        <AddToCart versionId="v-c">Add</AddToCart>
      </Provided>,
    )
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
    const modal = await waitFor(() => inside())
    await modal.findByText('$20.00')
    await act(async () => void fireEvent.click(modal.getByRole('button', { name: 'Add to cart' })))
    expect(await modal.findByText('That’s too long.')).toBeTruthy()
    expect(modal.queryByText('We couldn’t add it. Try again.')).toBeNull()
  })

  it('says when Edit can’t read the product’s questions, rather than open nothing', async () => {
    const line = viewCart(cartOf([{ ...line_('v-e', 1), id: 'line-e', answers: [{ questionId: 'q', question: 'Name', kind: 'TEXT', text: 'Asha', per: 'ITEM', amount: usd(0), choices: [], uploads: [] }] } as ReturnType<typeof line_>]) as never).lines[0]
    if (!line) throw new Error('no line')
    shopAnswering(() => ({ data: { product: null } }))
    render(
      <Provided client={client()}>
        <EditAnswers line={line} />
      </Provided>,
    )
    await act(async () => void fireEvent.click(screen.getByRole('button')))
    expect(await screen.findByRole('alert')).toBeTruthy()
  })
})

describe('answers in the order summary at review', () => {
  it('lists each answer on its own row, worded as the cart line words them', async () => {
    const { OrderSummary } = await import('./summary')
    const { createI18n } = await import('../platform/i18n/i18n')
    const { renderToStaticMarkup } = await import('react-dom/server')
    const { t } = createI18n('en-US')
    const cart = viewCart(
      cartOf([
        {
          ...line_('v-s', 1),
          id: 'line-s',
          answers: [
            { questionId: 'a', question: 'Toppings', kind: 'CHOICE', text: null, per: 'ITEM', amount: usd(500), choices: [{ choiceId: 'c1', label: 'Cheese', quantity: 2, free: 0 }, { choiceId: 'c2', label: 'Olives', quantity: 1, free: 0 }], uploads: [] },
            { questionId: 'b', question: 'Your photos', kind: 'UPLOAD', text: null, per: 'LINE', amount: usd(0), choices: [], uploads: [{ id: 'f1', kind: 'image' }, { id: 'f2', kind: 'image' }] },
          ],
        } as ReturnType<typeof line_>,
      ]) as never,
    )
    const html = renderToStaticMarkup(<OrderSummary cart={cart} at="checkout" locale="en-US" t={t} />)
    expect(html).toContain('Toppings: Cheese × 2 and Olives')
    expect(html).toContain('Your photos: 2 files')
  })
})

describe('the modal’s last rules', () => {
  describe('an optional pick-one question (#1572)', () => {
    const wrap: Question = { ...base, id: 'q-g', kind: 'CHOICE', label: 'Would you like gift wrapping?', choices: [choice('c-no', 'No, thanks', 0), choice('c-yes', 'Yes, gift wrap it', 4900)] }
    const priced = (a: { query: string; variables: Record<string, unknown> }) => {
      if (!a.query.includes('customisationQuote')) return { data: { addToCart: { cartToken: 't', cart: cartOf([line('v-g', 1)]) } } }
      return quote(((a.variables['answers'] as unknown[]) ?? []).length === 0 ? 1000 : 1049)
    }
    const open = async (questionsHere: Question[]) => {
      rememberQuestions({ id: 'p-g', name: 'Frock', versionIds: ['v-g'], questions: questionsHere })
      const asked = shopAnswering(priced)
      render(
        <Provided client={client()}>
          <AddToCart versionId="v-g">Add</AddToCart>
        </Provided>,
      )
      await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
      return { asked, modal: await waitFor(() => inside()) }
    }

    it('is a dropdown under its label: "-- Please select --" first, then the merchant’s choices with their extras (#1903)', async () => {
      const soldOut: Question = { ...wrap, choices: [...wrap.choices, choice('c-gone', 'Sold out', 100, false)] }
      const { modal } = await open([soldOut])
      const select = modal.getByRole('combobox', { name: 'Would you like gift wrapping?' })
      expect(select).toHaveProperty('value', '')
      expect(modal.getAllByRole('option').map((o) => o.textContent)).toEqual(['-- Please select --', 'No, thanks (+$0.00)', 'Yes, gift wrap it (+$49.00)', 'Sold out (Not available)'])
      expect(modal.getByRole('option', { name: /Sold out/ })).toHaveProperty('disabled', true)
      expect(modal.queryByRole('radio')).toBeNull()
    })

    it('adds a pick’s extra to the Total, and "-- Please select --" goes back to no answer', async () => {
      const { asked, modal } = await open([wrap])
      await modal.findByText('$10.00')
      const select = modal.getByRole('combobox', { name: 'Would you like gift wrapping?' })
      await act(async () => void fireEvent.change(select, { target: { value: 'c-yes' } }))
      await modal.findByText('$10.49')
      await act(async () => void fireEvent.change(select, { target: { value: '' } }))
      await modal.findByText('$10.00')
      expect(asked.filter((a) => a.query.includes('customisationQuote')).at(-1)?.variables['answers']).toEqual([])
    })

    it('adds to the cart with no answer', async () => {
      const done = vi.fn()
      rememberQuestions({ id: 'p-g', name: 'Frock', versionIds: ['v-g'], questions: [wrap] })
      const asked = shopAnswering(priced)
      render(
        <Provided client={client()}>
          <AddToCart versionId="v-g" onDone={done}>
            Add
          </AddToCart>
        </Provided>,
      )
      await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
      const modal = await waitFor(() => inside())
      await act(async () => void fireEvent.click(modal.getByRole('button', { name: 'Add to cart' })))
      await waitFor(() => expect(done).toHaveBeenCalledWith(true))
      expect(asked.find((a) => a.query.includes('addToCart'))?.variables).toMatchObject({ versionId: 'v-g', answers: [] })
    })

    it('keeps a pick-more question as checkboxes', async () => {
      const { modal } = await open([{ ...wrap, id: 'q-m', label: 'Pick a few', maxPicks: 2 }])
      expect(modal.queryByRole('combobox')).toBeNull()
      expect(modal.getAllByRole('checkbox')).toHaveLength(2)
    })

    it('shows the same on Edit for a cart line: its pick chosen in the dropdown', async () => {
      const wrapped = viewCart(
        cartOf([
          {
            ...line('v-g', 1),
            id: 'line-g',
            problem: null,
            answers: [{ questionId: 'q-g', question: wrap.label, kind: 'CHOICE', text: null, per: 'ITEM', amount: usd(4900), choices: [{ choiceId: 'c-yes', label: 'Yes, gift wrap it', quantity: 1, free: 0 }], uploads: [] }],
          } as ReturnType<typeof line>,
        ]) as never,
      ).lines[0]
      if (!wrapped) throw new Error('no line')
      shopAnswering((a) => (a.query.includes('query Questions') ? { data: { product: { name: 'Frock', questions: [wrap].map((q) => ({ ...q, choices: q.choices.map((c) => ({ ...c, photo: null })) })) } } } : priced(a)))
      render(
        <Provided client={client()}>
          <EditAnswers line={wrapped} />
        </Provided>,
      )
      await act(async () => void fireEvent.click(await screen.findByRole('button', { name: /Edit your choices/ })))
      const modal = await waitFor(() => inside())
      const select = modal.getByRole('combobox', { name: 'Would you like gift wrapping?' })
      expect(select).toHaveProperty('value', 'c-yes')
      await act(async () => void fireEvent.change(select, { target: { value: '' } }))
      expect(select).toHaveProperty('value', '')
    })
  })

  it('never keeps a file removed while it was still uploading, and takes it back', async () => {
    rememberQuestions({ id: 'p7', name: 'Print', versionIds: ['v-p'], questions: [{ ...base, id: 'q-p', kind: 'UPLOAD', label: 'Your photo' }] })
    const asked = shopAnswering(() => quote(900))
    let finish: () => void = () => undefined
    class Slow {
      upload = { onprogress: null }
      onload: (() => void) | null = null
      onerror = null
      status = 200
      responseText = JSON.stringify({ id: 'late-file', kind: 'image' })
      open() {}
      setRequestHeader() {}
      send() {
        finish = () => this.onload?.()
      }
    }
    vi.stubGlobal('XMLHttpRequest', Slow)
    render(
      <Provided client={client()}>
        <AddToCart versionId="v-p">Add</AddToCart>
      </Provided>,
    )
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
    const modal = await waitFor(() => inside())
    const input = modal.getByText('Add a photo').closest('label')?.querySelector('input') as HTMLInputElement
    await act(async () => void fireEvent.change(input, { target: { files: [new File(['x'], 'me.jpg', { type: 'image/jpeg' })] } }))
    await act(async () => void fireEvent.click(modal.getByRole('button', { name: 'Remove me.jpg' })))
    await act(async () => finish())
    // The file that arrived after its row was removed is deleted at once.
    const fetched = (globalThis.fetch as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls
    await waitFor(() => expect(fetched.some(([url, init]) => url === '/shop-api/uploads/late-file' && init.method === 'DELETE')).toBe(true))
    expect(asked.filter((a) => a.query.includes('customisationQuote')).every((a) => JSON.stringify(a.variables['answers']) === '[]')).toBe(true)
    expect(modal.queryByText('me.jpg')).toBeNull()
  })

  it('shows keyboard focus on the file button, whose input is visually hidden', async () => {
    const { customiseCss } = await import('./customiseStyles')
    expect(customiseCss).toContain('label[part~=add-file]:has(input:focus-visible)')
  })

  it('fills the confirm button with the text colour when the theme sets no accent, never white on white', async () => {
    const { customiseCss } = await import('./customiseStyles')
    const rule = customiseCss.split('\n').find((line) => line.startsWith('[part~=button][part~=primary]{')) ?? ''
    expect(rule).toContain('background:var(--df-sealed-accent,var(--df-sealed-color,#111))')
    expect(rule).toContain('color:var(--df-sealed-on-accent,var(--df-sealed-surface,#fff))')
    expect(rule).not.toContain('currentColor')
  })
})

describe('leaving the modal', () => {
  it('takes back the files uploaded in it when the shopper cancels', async () => {
    rememberQuestions({ id: 'p8', name: 'Poster', versionIds: ['v-c'], questions: [{ ...base, id: 'q-c', kind: 'UPLOAD', label: 'Your photo' }] })
    shopAnswering(() => quote(1200))
    class Quick {
      upload = { onprogress: null }
      onload: (() => void) | null = null
      onerror = null
      status = 200
      responseText = JSON.stringify({ id: 'kept-briefly', kind: 'image' })
      open() {}
      setRequestHeader() {}
      send() {
        this.onload?.()
      }
    }
    vi.stubGlobal('XMLHttpRequest', Quick)
    render(
      <Provided client={client()}>
        <AddToCart versionId="v-c">Add</AddToCart>
      </Provided>,
    )
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
    const modal = await waitFor(() => inside())
    const input = modal.getByText('Add a photo').closest('label')?.querySelector('input') as HTMLInputElement
    await act(async () => void fireEvent.change(input, { target: { files: [new File(['x'], 'p.jpg', { type: 'image/jpeg' })] } }))
    await act(async () => void fireEvent.click(modal.getByRole('button', { name: 'Cancel' })))
    const fetched = (globalThis.fetch as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls
    await waitFor(() => expect(fetched.some(([url, init]) => url === '/shop-api/uploads/kept-briefly' && init.method === 'DELETE')).toBe(true))
  })
})

describe('closing while work is in flight', () => {
  it('takes back a file still uploading when the shopper cancels, and keeps Cancel off while adding', async () => {
    rememberQuestions({ id: 'p9', name: 'Mat', versionIds: ['v-m'], questions: [{ ...base, id: 'q-m', kind: 'UPLOAD', label: 'Your photo' }] })
    shopAnswering(() => quote(700))
    let finish: () => void = () => undefined
    class Slow {
      upload = { onprogress: null }
      onload: (() => void) | null = null
      onerror = null
      status = 200
      responseText = JSON.stringify({ id: 'after-cancel', kind: 'image' })
      open() {}
      setRequestHeader() {}
      send() {
        finish = () => this.onload?.()
      }
    }
    vi.stubGlobal('XMLHttpRequest', Slow)
    render(
      <Provided client={client()}>
        <AddToCart versionId="v-m">Add</AddToCart>
      </Provided>,
    )
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
    const modal = await waitFor(() => inside())
    const input = modal.getByText('Add a photo').closest('label')?.querySelector('input') as HTMLInputElement
    await act(async () => void fireEvent.change(input, { target: { files: [new File(['x'], 'm.jpg', { type: 'image/jpeg' })] } }))
    await act(async () => void fireEvent.click(modal.getByRole('button', { name: 'Cancel' })))
    await act(async () => finish())
    const fetched = (globalThis.fetch as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls
    await waitFor(() => expect(fetched.some(([url, init]) => url === '/shop-api/uploads/after-cancel' && init.method === 'DELETE')).toBe(true))
  })

  it('keeps Cancel off while the cart takes the answers', async () => {
    rememberQuestions({ id: 'p10', name: 'Jug', versionIds: ['v-j'], questions: [{ ...base, id: 'q-j', kind: 'TEXT', label: 'Name' }] })
    let release: () => void = () => undefined
    shopAnswering((a) => (a.query.includes('customisationQuote') ? quote(800) : new Promise((resolve) => (release = () => resolve({ data: { addToCart: { cartToken: 't', cart: cartOf([line('v-j', 1)]) } } })))))
    render(
      <Provided client={client()}>
        <AddToCart versionId="v-j">Add</AddToCart>
      </Provided>,
    )
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
    const modal = await waitFor(() => inside())
    await modal.findByText('$8.00')
    await act(async () => void fireEvent.click(modal.getByRole('button', { name: 'Add to cart' })))
    await waitFor(() => expect(modal.getByRole('button', { name: 'Cancel' })).toHaveProperty('disabled', true))
    await act(async () => release())
  })
})

describe('the store portal’s Customisation (#1827)', () => {
  const options: Question[] = [
    { ...base, id: 'q-opt', kind: 'CHOICE', label: 'Customisation', maxPicks: 50, choices: [choice('c-wrap', 'Gift wrap', 490), choice('c-flowers', 'Flowers', 900)] },
    { ...base, id: 'q-memo', kind: 'TEXT', label: 'Note', maxLength: 500, multiline: true },
  ]
  /** The block drawn above the buy buttons, in its closed root. */
  const panel = () => {
    const host = document.querySelector('df-sealed[data-df-sealed="customise"]')
    const found = host && rootOf(host)?.querySelector('[part~=panel]')
    if (!found?.querySelector('fieldset')) throw new Error('No customise panel yet.')
    return within(found as HTMLElement)
  }

  it('shows each option as a card with its name, its price and a checkbox, any number ticked, then the message', async () => {
    rememberQuestions({ id: 'p-opt', name: 'Frock', versionIds: ['v-opt'], questions: options })
    shopAnswering(() => quote(2000))
    render(
      <Provided client={client()}>
        <AddToCart versionId="v-opt">Add</AddToCart>
      </Provided>,
    )
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
    const modal = await waitFor(() => inside())
    expect(modal.getByText('Customisation')).toBeTruthy()
    expect(modal.queryByText(/Pick up to/)).toBeNull()
    const wrap = modal.getByRole('checkbox', { name: /Gift wrap/ })
    const card = wrap.closest('label')
    expect(card?.getAttribute('part')).toBe('choice')
    expect(card?.querySelector('[part~=name]')?.textContent).toBe('Gift wrap')
    expect(card?.querySelector('[part~=extra]')?.textContent).toBe('+$4.90')
    await act(async () => void fireEvent.click(wrap))
    await act(async () => void fireEvent.click(modal.getByRole('checkbox', { name: /Flowers/ })))
    expect(modal.getAllByRole('checkbox').map((c) => (c as HTMLInputElement).checked)).toEqual([true, true])
    const message = modal.getByRole('textbox', { name: 'Message' })
    expect(message.tagName).toBe('TEXTAREA')
    expect(message.getAttribute('placeholder')).toBe('Add a message, like a name or a few words for the gift card')
    expect(modal.getByText('0 / 500')).toBeTruthy()
  })

  it('heads the modal with the product’s photo and name, closes with ✕, and puts the total beside the buttons', async () => {
    rememberQuestions({ id: 'p-head', name: 'Frock', photo: 'https://shop.test/frock.jpg', versionIds: ['v-head'], questions: options })
    shopAnswering(() => quote(2000))
    render(
      <Provided client={client()}>
        <AddToCart versionId="v-head">Add</AddToCart>
      </Provided>,
    )
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
    const modal = await waitFor(() => inside())
    expect(modal.getByRole('heading', { name: 'Customise before adding Frock' })).toBeTruthy()
    // The dialog keeps the name 3.4 gave it, so a catalogue that words customise.title still names it.
    expect(modal.getByRole('heading').closest('dialog')?.getAttribute('aria-label')).toBe('Before you add Frock')
    expect(modal.getByRole('heading').parentElement?.querySelector('img[part~=thumb]')?.getAttribute('src')).toBe('https://shop.test/frock.jpg')
    await modal.findByText('$20.00')
    expect(modal.getByText('Total').closest('[part~=actions]')).toBeTruthy()
    await act(async () => void fireEvent.click(modal.getByRole('button', { name: 'Close' })))
    await waitFor(() => expect(document.querySelector('df-sealed[data-df-sealed="customise"]')).toBeNull())
  })

  it('asks for an option’s photo under the studio frame’s path, as every other picture there', async () => {
    const withPhoto = [{ ...options[0], choices: [{ ...choice('c-wrap', 'Gift wrap', 490), photoUrl: 'http://shop.test/shop-api/assets/a' }] }] as Question[]
    rememberQuestions({ id: 'p-photo', name: 'Frock', versionIds: ['v-photo'], questions: withPhoto, display: 'PRODUCT_PAGE' })
    shopAnswering(() => quote(2000))
    render(
      <Provided client={client()} mode="studio">
        <AddToCart versionId="v-photo">Add</AddToCart>
      </Provided>,
    )
    const block = await waitFor(() => panel())
    expect(block.getByRole('checkbox', { name: /Gift wrap/ }).closest('label')?.querySelector('img')?.getAttribute('src')).toBe('/__studio/abcdefghijklmnopqrstuv/shop-api/assets/a')
  })

  it('shows a skeleton for the total from a tick until that tick’s total arrives', async () => {
    rememberQuestions({ id: 'p-wait', name: 'Frock', versionIds: ['v-wait'], questions: options, display: 'PRODUCT_PAGE' })
    let pending = later<unknown>()
    shopAnswering(() => pending.promise)
    render(
      <Provided client={client()}>
        <AddToCart versionId="v-wait">Add</AddToCart>
      </Provided>,
    )
    const block = await waitFor(() => panel())
    const total = () => block.getByText('Total').parentElement
    await act(async () => pending.settle(quote(2000)))
    await waitFor(() => expect(total()?.textContent).toContain('$20.00'))
    pending = later<unknown>()
    await act(async () => void fireEvent.click(block.getByRole('checkbox', { name: /Gift wrap/ })))
    expect(total()?.querySelector('[part~=total-working]')?.getAttribute('aria-label')).toBe('Working out the total…')
    expect(total()?.textContent).toBe('Total')
    await act(async () => pending.settle(quote(2490)))
    await waitFor(() => expect(total()?.textContent).toContain('$24.90'))
    expect(total()?.querySelector('[part~=total-working]')).toBeNull()
  })

  it('draws the options above Add to cart on the product page, and both buy buttons add with them, with no modal', async () => {
    rememberQuestions({ id: 'p-page', name: 'Frock', versionIds: ['v-page'], questions: options, display: 'PRODUCT_PAGE' })
    const asked = shopAnswering((a) => (a.query.includes('customisationQuote') ? quote(2490) : { data: { addToCart: { cartToken: 't', cart: cartOf([line('v-page', 1)]) } } }))
    const done = vi.fn()
    render(
      <Provided client={client()}>
        <AddToCart versionId="v-page" onDone={done}>
          Add
        </AddToCart>
        <BuyNow versionId="v-page">Buy</BuyNow>
      </Provided>,
    )
    const block = await waitFor(() => panel())
    expect(block.getByText('Customisation')).toBeTruthy()
    expect(block.queryByRole('button')).toBeNull()
    await act(async () => void fireEvent.click(block.getByRole('checkbox', { name: /Gift wrap/ })))
    await waitFor(() => expect(asked.filter((a) => a.query.includes('customisationQuote')).at(-1)?.variables['answers']).toHaveLength(1))
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
    await waitFor(() => expect(done).toHaveBeenCalledWith(true))
    expect(asked.find((a) => a.query.includes('addToCart'))?.variables).toMatchObject({ versionId: 'v-page', answers: [{ questionId: 'q-opt', choices: [{ choiceId: 'c-wrap', quantity: 1 }] }] })
    expect(document.querySelector('df-sealed[data-df-sealed="customise"]')?.parentElement?.querySelector('dialog')).toBeNull()
    const assign = vi.fn()
    vi.stubGlobal('location', { ...location, pathname: '/products/frock/', origin: location.origin, assign })
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Buy' })))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/checkout/'))
    expect(asked.filter((a) => a.query.includes('addToCart')).at(-1)?.variables).toMatchObject({ answers: [{ questionId: 'q-opt', choices: [{ choiceId: 'c-wrap', quantity: 1 }] }] })
  })

  it('heads any other questions “Customisation”, each under its own label, a pick-one list as a dropdown (#1903)', async () => {
    rememberQuestions({ id: 'p-old', name: 'Mug', versionIds: ['v-old'], questions })
    shopAnswering(() => quote(2800))
    render(
      <Provided client={client()}>
        <AddToCart versionId="v-old">Add</AddToCart>
      </Provided>,
    )
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
    const modal = await waitFor(() => inside())
    expect(modal.getByRole('heading', { name: 'Customisation' })).toBeTruthy()
    expect(modal.getByRole('group', { name: /Gift wrap/ })).toBeTruthy()
    expect(modal.getByRole('combobox', { name: 'Gift wrap' })).toBeTruthy()
    expect(modal.queryByRole('radio')).toBeNull()
    expect(modal.queryByRole('checkbox')).toBeNull()
  })

  it('asks text and photo questions on the product page too, and adds nothing until a required one is answered (#1903)', async () => {
    const asking: Question[] = [
      { ...base, id: 'q-name', kind: 'TEXT', label: 'Name to engrave', required: true, maxLength: 20 },
      { ...base, id: 'q-pic', kind: 'UPLOAD', label: 'Your photo', accept: 'IMAGE', maxFiles: 2 },
    ]
    rememberQuestions({ id: 'p-full', name: 'Mug', versionIds: ['v-full'], questions: asking, display: 'PRODUCT_PAGE' })
    const asked = shopAnswering((a) => {
      if (!a.query.includes('customisationQuote')) return { data: { addToCart: { cartToken: 't', cart: cartOf([line('v-full', 1)]) } } }
      const answers = (a.variables['answers'] as unknown[]) ?? []
      return answers.length === 0 ? quote(2800, [{ questionId: 'q-name', reason: 'REQUIRED' }]) : quote(2800)
    })
    const done = vi.fn()
    render(
      <Provided client={client()}>
        <AddToCart versionId="v-full" onDone={done}>
          Add
        </AddToCart>
      </Provided>,
    )
    const block = await waitFor(() => panel())
    expect(block.getByRole('heading', { name: 'Customisation' })).toBeTruthy()
    expect(block.getByText('Add a photo')).toBeTruthy()
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
    await waitFor(() => expect(block.getByText('Answer this question.')).toBeTruthy())
    expect(asked.some((a) => a.query.includes('addToCart'))).toBe(false)
    // The block said why on the question; the theme isn't told, so it adds no 'couldn't add' of its own.
    expect(done).not.toHaveBeenCalled()
    await act(async () => void fireEvent.change(block.getByRole('textbox', { name: 'Name to engrave' }), { target: { value: 'Asha' } }))
    await waitFor(() => expect(asked.filter((a) => a.query.includes('customisationQuote')).at(-1)?.variables['answers']).toHaveLength(1))
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Add' })))
    await waitFor(() => expect(done).toHaveBeenCalledWith(true))
    expect(asked.find((a) => a.query.includes('addToCart'))?.variables).toMatchObject({ versionId: 'v-full', answers: [{ questionId: 'q-name', text: 'Asha' }] })
  })
})
