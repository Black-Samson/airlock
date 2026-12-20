import { useCallback, useEffect, useRef, useState } from 'react'
import logo from '../brand/logo-dark.svg'
import logoMark from '../brand/logo-mark-dark.svg'
import { connectAirlock, getBalance, type AirlockApi, type Protection } from './airlock'
import { ConnectButtons } from './components/ConnectButtons'
import { ContactsPage } from './components/ContactsPage'
import { Footer } from './components/Footer'
import { GuardianPage } from './components/GuardianPage'
import { Home } from './components/Home'
import { OwnerPage } from './components/OwnerPage'
import { ReceivePage } from './components/ReceivePage'
import { ThemeButton } from './components/ThemeButton'
import { WalletButton } from './components/WalletButton'
import { CONTRACT_ID, EXPLORER_TX } from './config'
import { explainError, failures } from './errors'
import { formatAmount, formatBalance } from './format'
import { useHash } from './hooks'
import { readNames, saveName } from './names'
import { parseGuardianLink, parseGuardianTarget, parsePaymentLink } from './path'
import { connectExtension, getTestXlm, openPracticeAccount, WalletError, type Wallet } from './wallet'

const REFRESH_MS = 10_000

interface Snapshot extends Protection {
  balance: bigint | null
}
type Page = 'send' | 'receive' | 'contacts' | 'guardian'
const PAGES: [Page, string, string][] = [
  ['send', '#/', 'Send'],
  ['receive', '#/receive', 'Receive'],
  ['contacts', '#/contacts', 'Contacts'],
  ['guardian', '#/guardian', 'Guardian'],
]
const pageOf = (hash: string): Page => PAGES.find(([page, link]) => page !== 'send' && hash.startsWith(link))?.[0] ?? 'send'
interface Notice {
  kind: 'good' | 'bad'
  text: string
  hash?: string
}

export function App() {
  const hash = useHash()
  const page = pageOf(hash)
  const [names, setNames] = useState(readNames)
  const [session, setSession] = useState<{ wallet: Wallet; api: AirlockApi } | null>(null)
  const [data, setData] = useState<Snapshot | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const latest = useRef(0)
  const live = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    if (!session) return
    const turn = ++latest.current
    const [protection, balance] = await Promise.all([session.api.protection(), getBalance(session.wallet.address)])
    // A slower, older answer must not overwrite a newer one.
    if (turn === latest.current) setData({ ...protection, balance })
  }, [session])
  // After an action, a failed refresh is not worth an error: the timer tries again.
  const refresh = useCallback(() => load().catch(() => {}), [load])

  /** Runs one action at a time and always tells the user how it ended. */
  const run = useCallback(async (label: string, done: string | null, action: () => Promise<string | void>) => {
    setBusy(label)
    setNotice(null)
    try {
      const txHash = await action()
      if (done) setNotice({ kind: 'good', text: done, hash: txHash || undefined })
      return true
    } catch (e) {
      setNotice({ kind: 'bad', text: e instanceof WalletError ? e.message : explainError(e) })
      // What failed may have changed on the network, so show its state now.
      failures.dispatchEvent(new Event('failed'))
      return false
    } finally {
      setBusy(null)
    }
  }, [])

  useEffect(() => {
    if (!session) return
    load().catch((e) => setNotice({ kind: 'bad', text: explainError(e) }))
    const timer = setInterval(refresh, REFRESH_MS)
    failures.addEventListener('failed', refresh)
    return () => {
      clearInterval(timer)
      failures.removeEventListener('failed', refresh)
    }
  }, [session, load, refresh])

  // The button pressed can be far below the message, so bring the message into view.
  useEffect(() => {
    if (busy || notice) live.current?.scrollIntoView({ block: 'nearest' })
  }, [busy, notice])

  // A message about one page makes no sense on the next.
  useEffect(() => setNotice(null), [hash])

  const connect = (open: () => Promise<Wallet> | Wallet) =>
    run('Connecting…', null, async () => {
      const wallet = await open()
      if (wallet.kind === 'practice' && (await getBalance(wallet.address)) === null) await getTestXlm(wallet.address)
      setSession({ wallet, api: await connectAirlock(wallet) })
    })

  const disconnect = () => {
    latest.current++
    setSession(null)
    setData(null)
    setNotice(null)
  }

  const connectProps = {
    busy: busy !== null,
    onExtension: () => connect(connectExtension),
    onPractice: () => connect(openPracticeAccount),
  }

  return (
    <>
      <header className="top">
        <div className="column top-row">
          <a href="#/" className="logo-link">
            {/* On a narrow phone only the door fits next to the wallet button. */}
            <picture>
              <source media="(max-width: 27rem)" srcSet={logoMark} />
              <img src={logo} alt="Airlock" className="logo" />
            </picture>
          </a>
          <span className="pill">Testnet</span>
          <nav aria-label="Main">
            {PAGES.map(([name, link, label]) => (
              <a key={name} href={link} aria-current={page === name ? 'page' : undefined}>
                {label}
              </a>
            ))}
          </nav>
          <div className="bar-actions">
            <WalletButton wallet={session?.wallet ?? null} onDisconnect={disconnect} {...connectProps} />
            <ThemeButton />
          </div>
        </div>
      </header>

      <main className="column">
        {!CONTRACT_ID && (
          <p className="notice bad">No contract is set. Copy .env.example to .env in the web folder and restart.</p>
        )}

        {session && data && (
          <section className="account" aria-label="Your account">
            <p className="balance">{formatBalance(data.balance ?? 0n)} XLM</p>
            {data.balance === null && (
              <button
                disabled={busy !== null}
                onClick={async () => {
                  await run('Getting free test XLM…', 'Test XLM has arrived.', () =>
                    getTestXlm(session.wallet.address),
                  )
                  await refresh()
                }}
              >
                Get free test XLM
              </button>
            )}
          </section>
        )}

        <div aria-live="polite" className="live" ref={live}>
          {busy && <p className="notice busy">{busy}</p>}
          {notice && (
            <p className={`notice ${notice.kind}`}>
              {notice.text}{' '}
              {notice.hash && (
                <a href={EXPLORER_TX + notice.hash} target="_blank" rel="noreferrer">
                  See the record
                </a>
              )}
            </p>
          )}
        </div>

        {page === 'receive' ? (
          <ReceivePage
            key={hash}
            linkId={parsePaymentLink(hash)}
            address={session?.wallet.address ?? null}
            {...connectProps}
            onConfirm={async (p) => {
              const ok = await run('Confirming…', `Confirmed. ${formatAmount(p.amount)} XLM is in your account.`, () =>
                session!.api.confirm(p.id),
              )
              await refresh()
              return ok
            }}
            onRelease={async (p) => {
              const ok = await run('Collecting…', `${formatAmount(p.amount)} XLM has been paid.`, () =>
                session!.api.release(p.id),
              )
              await refresh()
              return ok
            }}
          />
        ) : page === 'guardian' ? (
          <GuardianPage
            key={hash}
            owner={parseGuardianLink(hash)}
            target={parseGuardianTarget(hash)}
            me={session?.wallet.address ?? null}
            api={session?.api ?? null}
            run={run}
            {...connectProps}
          />
        ) : !session && page === 'contacts' ? (
          <div className="split">
            <section>
              <h1>Trusted contacts</h1>
              <p>People you add here are paid at once, up to your limit. Connect first to see and change your contacts.</p>
            </section>
            <section>
              <ConnectButtons {...connectProps} />
            </section>
          </div>
        ) : !session ? (
          <Home {...connectProps} />
        ) : !data ? (
          <p className="loading">Loading your account…</p>
        ) : page === 'contacts' ? (
          <ContactsPage
            me={session.wallet.address}
            rules={data.account?.rules ?? null}
            contacts={data.contacts}
            names={names}
            busy={busy !== null}
            lookAlike={session.api.lookAlike}
            onAdd={async (address, name) => {
              const ok = await run('Adding the contact…', 'Added. They become a trusted contact in 24 hours.', () =>
                session.api.addContact(address),
              )
              if (ok) {
                saveName(address, name)
                setNames(readNames())
              }
              void refresh()
              return ok
            }}
            onRemove={async (address) => {
              const ok = await run('Removing the contact…', 'Removed. Payments to them wait again.', () =>
                session.api.removeContact(address),
              )
              if (ok) {
                saveName(address, '')
                setNames(readNames())
              }
              await refresh()
            }}
          />
        ) : (
          <OwnerPage
            me={session.wallet.address}
            api={session.api}
            account={data.account}
            change={data.change}
            balance={data.balance ?? 0n}
            waiting={data.waiting}
            contacts={data.contacts}
            names={names}
            busy={busy !== null}
            run={run}
            refresh={refresh}
          />
        )}
      </main>
      <Footer />
    </>
  )
}
