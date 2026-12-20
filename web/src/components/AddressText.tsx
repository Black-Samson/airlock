import { addressGroups } from '../format'

/** A full address in groups of four, so it can be checked by eye. Copying gives the plain address. */
export function AddressText({ address }: { address: string }) {
  return (
    <span className="address">
      {addressGroups(address).map((group, i) => (
        <span key={i}>{group}</span>
      ))}
    </span>
  )
}
