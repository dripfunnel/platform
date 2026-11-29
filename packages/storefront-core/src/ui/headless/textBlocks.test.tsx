// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Provided } from '../../../test/shop'
import { FaqList, faqGroups, TextBlocks } from './textBlocks'

// A policy's and an FAQ's text from a theme's content, drawn from plain lines.

afterEach(cleanup)

const faq = '## Orders\n\nQ: Where is my order?\nSign in to see it.\nIt updates as it moves.\n[Go to My Orders](/account/orders/)\n\nQ: Can I cancel?\nGet in touch.\n\n## Returns\n\nQ: Can I return it?\nYes, within the policy.'

describe('TextBlocks', () => {
  it('turns ## lines into headings, - and numbered lines into lists, and the rest into paragraphs', () => {
    render(<TextBlocks text={'## Shipping\n\nWe ship in two days.\n\n- India\n- Nepal\n\n1. Order\n2. Pay'} classes={{ heading: 'h', list: 'l', paragraph: 'p' }} />)
    expect(screen.getByRole('heading', { level: 2, name: 'Shipping' }).className).toBe('h')
    expect(screen.getByText('We ship in two days.').className).toBe('p')
    expect(screen.getAllByRole('list').map((l) => l.tagName)).toEqual(['UL', 'OL'])
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['India', 'Nepal', 'Order', 'Pay'])
  })
})

describe('faqGroups', () => {
  it('reads groups, questions, their answer lines and a closing link line', () => {
    expect(faqGroups(faq)).toEqual([
      {
        title: 'Orders',
        items: [
          { question: 'Where is my order?', answer: ['Sign in to see it.', 'It updates as it moves.'], link: { label: 'Go to My Orders', href: '/account/orders/' } },
          { question: 'Can I cancel?', answer: ['Get in touch.'], link: null },
        ],
      },
      { title: 'Returns', items: [{ question: 'Can I return it?', answer: ['Yes, within the policy.'], link: null }] },
    ])
  })

  it('keeps a link to another site as an answer line, never a link', () => {
    expect(faqGroups('## A\n\nQ: Where?\n[Elsewhere](https://example.com)')[0]?.items[0]).toEqual({ question: 'Where?', answer: ['[Elsewhere](https://example.com)'], link: null })
  })
})

describe('FaqList', () => {
  it('draws each question as a disclosure under its group, with the theme’s marker and its link', () => {
    const { container } = render(
      <Provided>
        <FaqList text={faq} marker={<i data-testid="marker" />} classes={{ question: 'q', link: 'a' }} />
      </Provided>,
    )
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Orders', 'Returns'])
    expect(container.querySelectorAll('details')).toHaveLength(3)
    expect(container.querySelector('summary')?.className).toBe('q')
    expect(screen.getAllByTestId('marker')).toHaveLength(3)
    expect(screen.getByRole('link', { name: 'Go to My Orders' }).getAttribute('href')).toBe('/account/orders/')
  })
})
