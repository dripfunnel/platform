// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { PhoneInput } from './PhoneInput'

afterEach(cleanup)

const Phone = ({ country, seen }: { country: string | undefined; seen: string[] }) => {
  const [value, setValue] = useState('')
  return (
    <PhoneInput
      aria-label="Mobile number"
      locale="en"
      countryLabel="Country code"
      country={country}
      value={value}
      onValue={(next) => {
        seen.push(next)
        setValue(next)
      }}
    />
  )
}

const code = () => screen.getByLabelText('Country code') as HTMLSelectElement
const number = () => screen.getByLabelText('Mobile number') as HTMLInputElement

describe('the shared phone input', () => {
  it('starts on the country it is given, with the flag beside the chosen code', () => {
    render(<Phone country="IN" seen={[]} />)
    expect(code().value).toBe('IN')
    expect(code().selectedOptions[0]?.textContent).toBe('🇮🇳 +91')
  })

  it('follows a new country while empty, and keeps a typed number’s code after it changes', () => {
    const seen: string[] = []
    const { rerender } = render(<Phone country="IN" seen={seen} />)
    rerender(<Phone country="GB" seen={seen} />)
    expect(code().value).toBe('GB')

    fireEvent.change(number(), { target: { value: '07946 095800' } })
    expect(seen.at(-1)).toBe('+447946095800')
    rerender(<Phone country="IN" seen={seen} />)
    expect(code().value).toBe('GB')
    expect(number().value).toBe('7946095800')
  })
})
