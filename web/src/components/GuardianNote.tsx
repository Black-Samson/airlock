import { StrKey } from '@stellar/stellar-sdk'
import { useState, type FormEvent } from 'react'
import { guardianLink } from '../path'
import { AddressText } from './AddressText'

interface Props {
  me: string
  guardian: string | null
  busy: boolean
  onAdd: (guardian: string) => Promise<boolean>
}

/** Shows the owner's guardian and the link to send them, or a form to add one. */
export function GuardianNote({ me, guardian, busy, onAdd }: Props) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  if (guardian) {
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(guardianLink(me))
        setCopied(true)
      } catch {
        prompt('Copy this link and send it to your guardian:', guardianLink(me))
      }
    }
    return (
      <section className="guardian-note">
        <h2>Your guardian</h2>
        <AddressText address={guardian} />
        <p>They can stop or approve your payments from their own device. Send them this link once.</p>
        <button className="second" onClick={copy}>
          {copied ? 'Link copied' : 'Copy link for guardian'}
        </button>
      </section>
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const address = text.trim()
    if (!StrKey.isValidEd25519PublicKey(address)) {
      return setError('This is not a full Stellar address. It should start with G and have 56 characters.')
    }
    if (address === me) return setError('Your guardian has to be someone else, not your own address.')
    setError('')
    await onAdd(address)
  }
  return (
    <section className="guardian-note">
      <details>
        <summary>Add a guardian</summary>
        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="new-guardian">Guardian’s address</label>
            <p className="hint" id="new-guardian-hint">
              Someone you trust. They can stop or approve your payments, but never take the money. This starts at once;
              removing them later takes 24 hours.
            </p>
            <input
              id="new-guardian"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-invalid={error !== ''}
              aria-describedby={error ? 'new-guardian-error new-guardian-hint' : 'new-guardian-hint'}
              autoComplete="off"
              spellCheck={false}
            />
            {error && (
              <p className="field-error" id="new-guardian-error" role="alert">
                {error}
              </p>
            )}
          </div>
          <button disabled={busy}>Add guardian</button>
        </form>
      </details>
    </section>
  )
}
