import { addressGroups } from '../format'

/** A full address in groups of four, so it can be checked by eye. With `compareWith`, the groups that differ are marked. */
export function AddressText({ address, compareWith }: { address: string; compareWith?: string }) {
  const other = compareWith ? addressGroups(compareWith) : null
  return (
    <span className="address">
      {addressGroups(address).map((group, i) => (
        <span key={i} className={other && other[i] !== group ? 'different' : undefined}>
          {group}
        </span>
      ))}
    </span>
  )
}
