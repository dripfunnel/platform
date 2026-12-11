import { messages } from '../../messages'
import { offersChoice, showConsent } from '../../tracking/tracking'
import { Card } from './parts'

const words = messages.profile.cookies

// The collector's banner again, so changing the choice is as easy as making it (#1986, docs/ui/store/README.md §6).
export const Cookies = ({ shown = offersChoice() }: { shown?: boolean }) => {
  if (!shown) return null
  return (
    <Card title={words.title} sub={words.sub}>
      <div>
        <button type="button" className="df-button" onClick={showConsent}>
          {words.open}
        </button>
      </div>
    </Card>
  )
}
