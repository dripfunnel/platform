// @vitest-environment happy-dom
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { messages } from '../../messages'
import { SignUp } from './SignUp'

afterEach(cleanup)

const words = messages.signUp

const show = async () => {
  const router = createRouter({ routeTree: createRootRoute({ component: SignUp }), history: createMemoryHistory({ initialEntries: ['/'] }) })
  await router.load()
  render(<RouterProvider router={router} />)
  await screen.findByLabelText(words.country)
}

const code = () => screen.getByLabelText(words.countryCode) as HTMLSelectElement
const country = () => screen.getByLabelText(words.country) as HTMLSelectElement
const number = () => screen.getByLabelText(words.phone) as HTMLInputElement

describe('partner sign-up’s mobile number', () => {
  it('starts on the country chosen, and keeps a typed number’s code when the country changes after', async () => {
    await show()
    fireEvent.change(country(), { target: { value: 'IN' } })
    expect(code().value).toBe('IN')
    expect(code().selectedOptions[0]?.textContent).toBe('🇮🇳 +91')

    fireEvent.change(number(), { target: { value: '98123 45678' } })
    fireEvent.change(country(), { target: { value: 'GB' } })
    expect(code().value).toBe('IN')
    expect(number().value).toBe('9812345678')
  })
})
