import { useEffect, useState } from 'react'

const lineMs = 2600
const faces = ['front', 'back', 'right', 'left', 'top', 'bottom'] as const

/**
 * A spinning cube for the long waits on Home's checklist (building the site, making it live). `lines` rotate under it
 * for sighted users only; the step's own status line is what a screen reader hears, once.
 */
export const Loader3D = ({ variant, title, lines }: { variant: 'build' | 'launch'; title: string; lines: readonly string[] }) => {
  const [line, setLine] = useState(0)
  useEffect(() => {
    if (lines.length < 2) return
    const timer = setInterval(() => setLine((n) => (n + 1) % lines.length), lineMs)
    return () => clearInterval(timer)
  }, [lines.length])
  return (
    <div className={`df-loader3d df-loader3d--${variant}`}>
      <div className="df-loader3d-stage" aria-hidden="true">
        <div className="df-loader3d-cube">
          {faces.map((face) => (
            <span key={face} className={`df-loader3d-face df-loader3d-face--${face}`} />
          ))}
        </div>
        {variant === 'launch' && <span className="df-loader3d-orbit" />}
        <span className="df-loader3d-shadow" />
      </div>
      <div className="df-loader3d-text">
        <strong role="status">{title}</strong>
        {lines.length > 0 && (
          <span key={line} className="df-loader3d-line" aria-hidden="true">
            {lines[line]}
          </span>
        )}
      </div>
    </div>
  )
}
