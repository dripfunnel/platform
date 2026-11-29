// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Provided } from '../../../test/shop'
import { OptionPicker } from './optionPicker'

// #1360 in core: a value out of stock with the other choices made is announced and focusable, but can't be chosen.

afterEach(cleanup)

const page = (choose = vi.fn()) => ({
  choose,
  options: [
    {
      id: 'size',
      name: 'Size',
      chosen: 'm',
      values: [
        { id: 's', name: 'Small', selected: false, available: true },
        { id: 'm', name: 'Medium', selected: true, available: true },
        { id: 'l', name: 'Large', selected: false, available: false },
      ],
    },
  ],
})

const classes = { value: 'value', valueOn: 'on', valueNote: 'note' }

describe('OptionPicker', () => {
  it('draws each option as a named group of pressed or unpressed buttons, with the theme’s classes', () => {
    render(<Provided><OptionPicker page={page()} classes={classes} /></Provided>)
    const group = screen.getByRole('group', { name: 'Size' })
    expect(within(group).getByRole('button', { name: 'Medium' }).getAttribute('aria-pressed')).toBe('true')
    expect(within(group).getByRole('button', { name: 'Medium' }).className).toBe('on')
    expect(within(group).getByRole('button', { name: 'Small' }).className).toBe('value')
  })

  it('chooses a value in stock, and refuses one out of stock while keeping it focusable and announced', () => {
    const choose = vi.fn()
    render(<Provided><OptionPicker page={page(choose)} classes={classes} /></Provided>)
    fireEvent.click(screen.getByRole('button', { name: 'Small' }))
    expect(choose).toHaveBeenCalledWith('size', 's')
    const gone = screen.getByRole('button', { name: 'Large, out of stock' })
    expect(gone.getAttribute('aria-disabled')).toBe('true')
    expect(gone.hasAttribute('disabled')).toBe(false)
    fireEvent.click(gone)
    expect(choose).toHaveBeenCalledTimes(1)
    expect(within(gone).getByText('Out of stock').getAttribute('aria-hidden')).toBe('true')
  })

  it('draws nothing for a product without options', () => {
    const { container } = render(<Provided><OptionPicker page={{ choose: vi.fn(), options: [] }} /></Provided>)
    expect(container.innerHTML).toBe('')
  })
})
