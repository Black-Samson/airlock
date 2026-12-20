import { StrKey } from '@stellar/stellar-sdk'
import { useState, type FormEvent } from 'react'
import type { Contact, Rules } from '../airlock'
import { cleanAddress, formatAmount } from '../format'
import { lookAlikeSign } from '../risk'
import { AddressText } from './AddressText'
import { ContactList } from './ContactList'
import { Signs } from './Signs'

interface Props {
  me: string
  /** Null while Airlock is not turned on. */
  rules: Rules | null
  contacts: Contact[]
  names: Record<string, string>
  busy: boolean
  lookAlike: (address: string) => Promise<string | null>
  onAdd: (address: string, name: string) => Promise<boolean>
  onRemove: (address: string) => Promise<void>
}

export function ContactsPage({ me, rules, contacts, names, busy, lookAlike, onAdd, onRemove }: Props) {
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [imitates, setImitates] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)

  if (!rules) {
    return (
      <section className="split">
        <div>
          <h1>Trusted contacts</h1>
          <p>Turn on Airlock first. Then you can add people who get paid at once.</p>
          <a href="#/">Go to Turn on Airlock</a>
        </div>
      </section>
    )
  }

  const address = cleanAddress(text)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setImitates(null)
    if (!StrKey.isValidEd25519PublicKey(address)) {
      return setError('This is not a full Stellar address. It should start with G and have 56 characters.')
    }
    if (address === me) return setError('This is your own address.')
    if (contacts.some((c) => c.address === address)) return setError('This address is already in your contacts.')
    setError('')
    setChecking(true)
    try {
      const known = await lookAlike(address)
      if (known) return setImitates(known)
    } catch {
      return setError('We could not check this address right now, so it was not added. Try again in a minute.')
    } finally {
      setChecking(false)
    }
    if (await onAdd(address, name.trim())) {
      setName('')
      setText('')
    }
  }

  const limit = formatAmount(rules.contact_limit)
  return (
    <div className="split">
      <section>
        <h1>Trusted contacts</h1>
        <p>
          Payments to a trusted contact go through at once, up to {limit} XLM each. Only add people you know and pay
          often.
        </p>
        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="name">Name</label>
            <p className="hint" id="name-hint">
              Only kept in this browser, never on the blockchain.
            </p>
            <input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-describedby="name-hint" autoComplete="off" />
          </div>
          <div className="field">
            <label htmlFor="address">Address</label>
            <input
              id="address"
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                setImitates(null)
              }}
              aria-invalid={error !== '' || imitates !== null}
              aria-describedby={error ? 'address-error' : undefined}
              autoComplete="off"
              spellCheck={false}
            />
            {error && (
              <p className="field-error" id="address-error" role="alert">
                {error}
              </p>
            )}
          </div>
          {imitates && (
            <div className="check blocked" role="alert">
              <p>You entered:</p>
              <AddressText address={address} />
              <Signs signs={[lookAlikeSign(imitates)]} address={address} names={names} />
            </div>
          )}
          <div className="check">
            <p className="path">A new contact becomes trusted after 24 hours</p>
            <p>
              Until then, payments to them wait like any other. This gives you time to change your mind if someone talked
              you into it. Your guardian can remove them too.
            </p>
          </div>
          <button disabled={busy || checking || imitates !== null}>{checking ? 'Checking the address…' : 'Add contact'}</button>
        </form>
      </section>

      <section>
        <h2 className="list-title">Your contacts</h2>
        {contacts.length === 0 && <p>You have not added anyone yet.</p>}
        <ContactList contacts={contacts} names={names} busy={busy} onRemove={onRemove} />
      </section>
    </div>
  )
}
