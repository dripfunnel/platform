import { useState } from 'react'
import { messages } from '../messages'
import { chooseTracking, currentVisit, decide, type Choice } from './tracking'
import './consentBar.css'

const words = messages.trackingConsent

// Accept and Reject carry equal weight, so saying no is as easy as saying yes (#1986).
export const ConsentBar = ({ asking = decide(currentVisit()) === 'ask' }: { asking?: boolean }) => {
  const [open, setOpen] = useState(asking)
  if (!open) return null
  const choose = (choice: Choice) => {
    chooseTracking(choice)
    setOpen(false)
  }
  return (
    <section className="df-consent-bar" aria-label={words.label}>
      <p>{words.text}</p>
      <div className="df-consent-bar__actions">
        <button type="button" className="df-button" onClick={() => choose('denied')}>
          {words.reject}
        </button>
        <button type="button" className="df-button" onClick={() => choose('granted')}>
          {words.accept}
        </button>
      </div>
    </section>
  )
}
