import { CONTRACT_ID, EXPLORER_CONTRACT, SOURCE_URL } from '../config'

export function Footer() {
  return (
    <footer className="column">
      <p>
        Runs on the Stellar test network with testnet XLM: free test money with no value. Airlock is a hackathon project
        and has not been audited, so never use it with real funds.
      </p>
      <ul className="footer-links">
        <li>
          <a href="#/guardian">Protect someone</a>
        </li>
        <li>
          <a href={SOURCE_URL} target="_blank" rel="noreferrer">
            Source code
          </a>
        </li>
        {CONTRACT_ID && (
          <li>
            <a href={EXPLORER_CONTRACT + CONTRACT_ID} target="_blank" rel="noreferrer">
              Contract on the blockchain
            </a>
          </li>
        )}
      </ul>
    </footer>
  )
}
