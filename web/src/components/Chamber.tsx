import type { ReactNode } from 'react'

export type Exit = 'cancelled' | 'released'

interface Props {
  open?: 'inner' | 'outer'
  /** Who is at the inner door and at the outer door, as the visitor sees it. */
  sides?: [string, string]
  children: ReactNode
}

/** The airlock: the inner door leads back to the owner, the outer door to the receiver. */
export function Chamber({ open, sides = ['You', 'Receiver'], children }: Props) {
  return (
    <div>
      <div className="sides" aria-hidden="true">
        <span>{sides[0]}</span>
        <span>{sides[1]}</span>
      </div>
      <div className="room">
        <span className={`gate inner ${open === 'inner' ? 'open' : ''}`} />
        <span className={`gate outer ${open === 'outer' ? 'open' : ''}`} />
        {children}
      </div>
    </div>
  )
}

/** A ring that empties as the time runs out. `left` goes from 1 to 0. */
export function Ring({ left, children }: { left: number; children: ReactNode }) {
  const length = 2 * Math.PI * 44
  return (
    <div className="ring">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="track" cx="50" cy="50" r="44" />
        <circle
          className="time-left"
          cx="50"
          cy="50"
          r="44"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - Math.min(1, Math.max(0, left)))}
        />
      </svg>
      <div className="ring-text">{children}</div>
    </div>
  )
}
