interface Props {
  busy: boolean
  onExtension: () => void
  onPractice: () => void
}

export function ConnectButtons({ busy, onExtension, onPractice }: Props) {
  return (
    <div className="stack">
      <button onClick={onPractice} disabled={busy}>
        Try it with a practice account
      </button>
      <p className="hint">Free test money, nothing to install. The account stays in this browser.</p>
      <button className="second" onClick={onExtension} disabled={busy}>
        Connect my Varial wallet
      </button>
      <p className="hint">Varial is the new name of Freighter. Set it to Testnet first.</p>
    </div>
  )
}
