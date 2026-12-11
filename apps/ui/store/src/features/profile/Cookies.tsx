import { useState } from 'react'
import { messages } from '../../messages'
import { chooseTracking, choiceInForce, offersChoice, type Choice } from '../../tracking/tracking'
import { Card } from './parts'

const words = messages.profile.cookies

// Changing the ad-tracking choice is as easy as making it (#1986, docs/ui/store/README.md §6).
export const Cookies = ({ shown = offersChoice() }: { shown?: boolean }) => {
  const [choice, setChoice] = useState<Choice | null>(() => choiceInForce())
  if (!shown) return null
  const pick = (next: Choice) => {
    chooseTracking(next)
    setChoice(next)
  }
  return (
    <Card title={words.title} sub={words.sub}>
      <div role="radiogroup" aria-label={words.label} className="df-profile-toggle">
        {(['granted', 'denied'] as const).map((option) => (
          <button key={option} type="button" role="radio" aria-checked={choice === option} onClick={() => pick(option)}>
            {words[option]}
          </button>
        ))}
      </div>
    </Card>
  )
}
