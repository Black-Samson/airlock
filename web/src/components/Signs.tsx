import type { Sign } from '../risk'
import { AddressText } from './AddressText'

/** Warning signs, each with the reason in plain words. */
export function Signs({ signs, address, names }: { signs: Sign[]; address: string; names: Record<string, string> }) {
  return signs.map((s) => (
    <div key={s.title} className={`sign ${s.level}`}>
      <p className="sign-title">{s.title}</p>
      <p>{s.why}</p>
      {s.imitates && (
        <>
          <p>The one you know{names[s.imitates] ? ` (${names[s.imitates]})` : ''}, with the differences marked:</p>
          <AddressText address={s.imitates} compareWith={address} />
        </>
      )}
    </div>
  ))
}
