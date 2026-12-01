'use client'

import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { layout as styles } from '../styles/layout'

/** The header's search, behind an icon: the panel holds core's SearchField, next in the tab order after the button. */
export const SearchToggle = ({ label, children }: { label: string; children: ReactNode }) => {
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const close = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || !open) return
    setOpen(false)
    toggle.current?.focus()
  }
  return (
    <div className={styles.searchWrap} onKeyDown={close}>
      <button ref={toggle} type="button" className={styles.tool} aria-expanded={open} aria-controls="site-search" onClick={() => setOpen(!open)}>
        <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM15.5 15.5L20 20" />}
        </svg>
        <span className={styles.hidden}>{label}</span>
      </button>
      <div id="site-search" className={open ? styles.searchPanelOpen : styles.searchPanel}>
        <div className={styles.searchInner}>{children}</div>
      </div>
    </div>
  )
}
