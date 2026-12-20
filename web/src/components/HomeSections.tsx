import { useState, type ReactNode } from 'react'

const STEPS: [string, string][] = [
  ['You send', 'Airlock first looks for warning signs, such as an address that only looks like one you know.'],
  ['It goes, or it waits', 'A trusted contact is paid at once, up to your limit. A new address or a big amount waits in the airlock.'],
  ['Someone can step in', 'You can cancel until it leaves. So can your guardian, if you chose one. The money always goes back to you.'],
  ['It leaves', 'When the wait is over, the payment can go through. A receiver can confirm a small one sooner, and your guardian can approve any.'],
]

const PEOPLE: [string, string, string][] = [
  [
    'Parents and grandparents',
    'A “bank agent” calls and says your money is in danger and must be moved now.',
    'The payment waits, and your guardian can get an alert. Turning the protection off takes 24 hours, so the call cannot rush it.',
  ],
  [
    'Small businesses',
    'An email says a supplier’s account details have changed, and the next invoice should go to a new address.',
    'A first payment to a new address waits, so there is time to call the supplier on a number you already have.',
  ],
  [
    'Traders',
    'You copy an address from your history, but a scammer planted one that starts and ends the same way.',
    'Airlock compares it with the addresses you know and stops the payment before it is sent.',
  ],
  [
    'Anyone paying someone new',
    'Rent to a new landlord, a deposit, a first payment to a friend abroad.',
    'If you mistyped the address, you can still cancel. If it is right, the receiver can confirm and get a small payment at once.',
  ],
]

type Question = [string, string]

/** Shown at once. Each answer is two sentences at most. */
const QUESTIONS: Question[] = [
  [
    'Does every payment wait?',
    'No: payments to your trusted contacts go through at once, up to a limit you set. Others wait, a short time for small amounts and longer for big ones or when something looks wrong, unless the receiver confirms — then small payments go through at once.',
  ],
  [
    'Who can cancel, and can my guardian take my money?',
    'You can cancel a waiting payment, and so can your guardian: someone you trust, who gets an alert and decides from their own phone. Either way the money goes back to you, and a guardian can only cancel or approve, never send money, change the receiver or reach your account.',
  ],
  [
    'Does the receiver have to wait, or need Airlock?',
    'They only need a Stellar account, not Airlock. They can confirm a small payment to get it at once, your guardian can approve any payment, and otherwise it is released to them when the wait is over.',
  ],
  [
    'What if someone on the phone tells me to turn it off?',
    'Making your protection weaker takes 24 hours, and your guardian can stop it. That gives you time to hang up and ask someone you trust.',
  ],
  [
    'What if I paste a look-alike address?',
    'Airlock compares it with your contacts and the addresses you paid before, and stops the payment if the start or end matches but the rest differs. For your very first payment there is nothing to compare with yet.',
  ],
  [
    'Can Airlock stop every scam?',
    'No: it gives you time, and if nobody notices during the wait, the payment goes through. Once the money has left, Airlock cannot bring it back.',
  ],
]

/** Behind "More questions". */
const MORE_QUESTIONS: Question[] = [
  [
    'Who holds the money while it waits?',
    'A contract on the Stellar network: a program with fixed rules that can only pay the receiver or send the money back to you. Nobody has a key to it, not us and not your guardian.',
  ],
  [
    'Which money can I send?',
    'The contract works with any money on Stellar, including digital dollars such as USDC. This app uses XLM on the Stellar test network: free test money with no value.',
  ],
  [
    'Do I need a wallet?',
    'No: a practice account is made in your browser with free test money, and needs nothing installed. You can also connect a Varial wallet (formerly Freighter) set to the test network.',
  ],
  [
    'What does it cost?',
    'Airlock charges nothing. Each payment, cancel or release pays a small Stellar network fee in XLM, which on the test network is free test money.',
  ],
  ['Can I use it with real money?', 'Not yet. It runs on the Stellar test network, and nobody has audited it.'],
]

const Questions = ({ list }: { list: Question[] }) =>
  list.map(([question, answer]) => (
    <details key={question}>
      <summary>{question}</summary>
      <p>{answer}</p>
    </details>
  ))

/** A rounded button with an arrow in a coloured square. */
function PillButton({ children, kind, onClick, href }: { children: ReactNode; kind: 'main' | 'other'; onClick?: () => void; href?: string }) {
  const inside = (
    <>
      <span>{children}</span>
      <span className="arrow" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M5 12h13M13 6l6 6-6 6" />
        </svg>
      </span>
    </>
  )
  return href ? (
    <a className={`pill-button ${kind}`} href={href}>
      {inside}
    </a>
  ) : (
    <button className={`pill-button ${kind}`} onClick={onClick}>
      {inside}
    </button>
  )
}

export function HomeSections({ busy, onPractice }: { busy: boolean; onPractice: () => void }) {
  const [more, setMore] = useState(false)
  return (
    <>
      <section className="home-section" aria-labelledby="how">
        <h2 id="how">How it works</h2>
        <ol className="steps">
          {STEPS.map(([title, text]) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="home-section" aria-labelledby="who">
        <h2 id="who">Who it’s for</h2>
        <ul className="people">
          {PEOPLE.map(([who, risk, help]) => (
            <li key={who}>
              <h3>{who}</h3>
              <p>{risk}</p>
              <p className="helps">{help}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="home-section faq" aria-labelledby="faq">
        <div>
          <h2 id="faq">Questions people ask</h2>
          <p>The quickest answer is to try it. Free test money, nothing to install.</p>
          <button className="second" disabled={busy} onClick={onPractice}>
            Try it with a practice account
          </button>
        </div>
        <div>
          <Questions list={QUESTIONS} />
          {more && (
            <div id="more-questions">
              <Questions list={MORE_QUESTIONS} />
            </div>
          )}
          <button className="quiet more" aria-expanded={more} aria-controls="more-questions" onClick={() => setMore(!more)}>
            {more ? 'Fewer questions' : 'More questions'}
          </button>
        </div>
      </section>

      <section className="closing" aria-labelledby="closing">
        <h2 id="closing">Send like you can take it back.</h2>
        <div className="closing-buttons">
          <PillButton kind="main" onClick={busy ? undefined : onPractice}>
            Try it with a practice account
          </PillButton>
          <PillButton kind="other" href="#/guardian">
            Protect someone
          </PillButton>
        </div>
      </section>
    </>
  )
}
