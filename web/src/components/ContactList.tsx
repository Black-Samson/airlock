import { useState } from 'react'
import type { Contact } from '../airlock'
import { formatWait } from '../format'
import { useNow } from '../hooks'
import { AddressText } from './AddressText'

/** Names live in the owner's browser, so a guardian has none. */
const NO_NAMES: Record<string, string> = {}

interface Props {
  contacts: Contact[]
  names?: Record<string, string>
  busy: boolean
  onRemove: (address: string) => Promise<void>
}

export function ContactList({ contacts, names = NO_NAMES, busy, onRemove }: Props) {
  const now = useNow()
  const [removing, setRemoving] = useState<string | null>(null)
  return (
    <ul className="contacts">
      {contacts.map((c) => {
        const left = c.since - now
        const label = names[c.address] ?? (names === NO_NAMES ? 'Contact' : 'No name in this browser')
        return (
          <li key={c.address}>
            <div className="contact-head">
              <h3>{label}</h3>
              <p className={left > 0 ? 'state pending' : 'state'}>
                {left > 0 ? `Trusted in ${formatWait(left)}` : 'Trusted'}
              </p>
            </div>
            <AddressText address={c.address} />
            {removing === c.address ? (
              <div className="confirm-remove">
                <p>Remove this contact? Adding them back takes 24 hours.</p>
                <div className="buttons">
                  <button
                    className="stop"
                    disabled={busy}
                    onClick={async () => {
                      await onRemove(c.address)
                      setRemoving(null)
                    }}
                  >
                    Remove contact
                  </button>
                  <button className="quiet" autoFocus onClick={() => setRemoving(null)}>
                    Keep contact
                  </button>
                </div>
              </div>
            ) : (
              <button
                className="quiet"
                disabled={busy}
                onClick={() => setRemoving(c.address)}
                aria-label={`Remove ${names[c.address] ?? 'contact'}`}
              >
                Remove
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
