import { CONTRACT_ID, EXPLORER_CONTRACT, SOURCE_URL } from '../config'

const HACKATHON_URL = 'https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail'

interface Link {
  label: string
  href: string
  away?: boolean
}
const COLUMNS: [string, Link[]][] = [
  [
    'Use Airlock',
    [
      { label: 'Send', href: '#/' },
      { label: 'Receive', href: '#/receive' },
      { label: 'Contacts', href: '#/contacts' },
      { label: 'Protect someone', href: '#/guardian' },
    ],
  ],
  [
    'The project',
    [
      { label: 'Source code', href: SOURCE_URL, away: true },
      { label: 'Honest limits', href: `${SOURCE_URL}#honest-limits`, away: true },
      ...(CONTRACT_ID ? [{ label: 'Contract on the blockchain', href: EXPLORER_CONTRACT + CONTRACT_ID, away: true }] : []),
      { label: 'Stellar Hacks: Full Orbit', href: HACKATHON_URL, away: true },
    ],
  ],
]

export function Footer() {
  return (
    <footer className="site-footer">
      {/* The doorway from the logo, very large and faint. */}
      <svg className="footer-door" viewBox="0 0 96 96" aria-hidden="true">
        <path d="M14 88V44a34 34 0 0 1 68 0v44z" />
        <path d="M39 38V70M57 38V70" className="bars" />
      </svg>
      <div className="column footer-grid">
        <div className="footer-about">
          <p className="footer-name">Airlock</p>
          <p>
            Runs on the Stellar test network with testnet XLM: free test money with no value. Airlock is a hackathon
            project and has not been audited, so never use it with real funds.
          </p>
        </div>
        {COLUMNS.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <h2>{title}</h2>
            <ul>
              {links.map((l) => (
                <li key={l.label}>
                  <a href={l.href} {...(l.away && { target: '_blank', rel: 'noreferrer' })}>
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  )
}
