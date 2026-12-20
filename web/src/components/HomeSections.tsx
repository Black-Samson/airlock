import type { ReactNode } from 'react'

const STEPS: [string, string][] = [
  ['You send', 'Airlock first looks for warning signs, such as an address that only looks like one you know.'],
  ['It goes, or it waits', 'A trusted contact is paid at once, up to your limit. A new address or a big amount waits in the airlock.'],
  ['Someone can step in', 'You can cancel until it leaves. So can your guardian, if you chose one. The money always goes back to you.'],
  ['It leaves', 'When the wait is over, the payment can go through. A receiver can confirm a small one sooner, and your guardian can approve any.'],
]

const QUESTIONS: [string, ReactNode][] = [
  [
    'Who holds the money while it waits?',
    'A contract on the Stellar network: a program that follows fixed rules. It can only pay the receiver or send the money back to you. We have no key to it, and neither does your guardian.',
  ],
  [
    'What if someone on the phone tells me to turn it off?',
    'Making your protection weaker takes 24 hours, and your guardian can stop it. That gives you time to hang up and ask someone you trust.',
  ],
  [
    'What does a guardian do?',
    'A guardian is someone you trust, such as your daughter or a colleague. They can cancel or approve your waiting payments. They can never take the money or send a payment for you.',
  ],
  [
    'Does the receiver need Airlock?',
    'No. They only need a Stellar account. If they want a small payment sooner, they can open your payment link and confirm.',
  ],
  [
    'Can Airlock stop every scam?',
    'No. It gives you time. If nobody notices during the wait, the payment goes through. Once the money has left, Airlock cannot bring it back.',
  ],
  [
    'Can I use it with real money?',
    'Not yet. It runs on the Stellar test network with free test money, and nobody has audited it.',
  ],
]

export function HomeSections() {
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
      <section className="home-section faq" aria-labelledby="faq">
        <h2 id="faq">Questions people ask</h2>
        <div>
          {QUESTIONS.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  )
}
