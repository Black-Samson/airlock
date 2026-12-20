import { useRef } from 'react'
import type { Wallet } from '../wallet'
import { AddressText } from './AddressText'
import { ConnectButtons } from './ConnectButtons'

interface Props {
  wallet: Wallet | null
  busy: boolean
  onExtension: () => void
  onPractice: () => void
  onDisconnect: () => void
}

const shorten = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`

/** Connects a wallet, or shows which one is connected. */
export function WalletButton({ wallet, busy, onExtension, onPractice, onDisconnect }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const closeAnd = (action: () => void) => () => {
    dialog.current?.close()
    action()
  }
  return (
    <>
      <button
        className="bar-button"
        aria-haspopup="dialog"
        aria-label={wallet ? `Your account, ${shorten(wallet.address)}` : undefined}
        onClick={() => dialog.current?.showModal()}
      >
        {wallet ? shorten(wallet.address) : 'Connect'}
      </button>
      {/* A press on the dialog itself, not on its content, is a press on the backdrop. */}
      <dialog ref={dialog} aria-labelledby="wallet-title" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <div className="dialog-content">
          <h2 id="wallet-title">
            {!wallet ? 'Connect' : wallet.kind === 'practice' ? 'Your practice account' : 'Your wallet'}
          </h2>
          {wallet ? (
            <>
              <AddressText address={wallet.address} />
              <div className="buttons">
                <button className="second" disabled={busy} onClick={closeAnd(onDisconnect)}>
                  Disconnect
                </button>
                <button className="quiet" onClick={closeAnd(() => {})}>
                  Close
                </button>
              </div>
            </>
          ) : (
            <>
              <ConnectButtons busy={busy} onExtension={closeAnd(onExtension)} onPractice={closeAnd(onPractice)} />
              <button className="quiet" onClick={closeAnd(() => {})}>
                Close
              </button>
            </>
          )}
        </div>
      </dialog>
    </>
  )
}
