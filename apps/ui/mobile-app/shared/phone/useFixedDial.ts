import { useEffect, useRef } from 'react'
import { fixedDial } from './fixedDial'

/**
 * `fixedDial` for a field whose country may arrive after the person starts typing: what they typed meanwhile is
 * given back as E.164 once the country is known. A value the field was opened with is left as it was.
 */
export const useFixedDial = (value: string, country: string | null | undefined, onChange: (value: string) => void) => {
  const dial = fixedDial(value, country)
  const typedEarly = useRef(false)
  const latest = useRef({ value, onChange })
  latest.current = { value, onChange }
  useEffect(() => {
    if (!country || !typedEarly.current) return
    typedEarly.current = false
    const converted = fixedDial('', country).toValue(latest.current.value)
    if (converted !== latest.current.value) latest.current.onChange(converted)
  }, [country])
  return {
    code: dial.code,
    shown: dial.shown,
    onChangeText: (typed: string) => {
      if (!country) typedEarly.current = true
      onChange(dial.toValue(typed))
    },
  }
}
