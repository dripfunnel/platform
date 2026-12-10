// The ad-attribution snippet index.html loads on mystore.dripfunnel.com only.
interface Window {
  funnel?: {
    identify: (userId: string) => void
    track: (event: string) => void
    consent: (state: 'granted' | 'denied') => void
  }
}
