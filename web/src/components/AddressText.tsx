import { addressGroups } from '../format'
import { CopyButton } from './CopyButton'

/**
 * A full address in groups of four, so it can be checked by eye, with a button that copies it without spaces.
 * With `compareWith`, the groups that differ are marked.
 */
export function AddressText({ address, compareWith }: { address: string; compareWith?: string }) {
  const other = compareWith ? addressGroups(compareWith) : null
  return (
    <span className="address-row">
      <span className="address">
        {addressGroups(address).map((group, i) => (
          <span key={i} className={other && other[i] !== group ? 'different' : undefined}>
            {group}
          </span>
        ))}
      </span>
      <CopyButton text={address} ariaLabel="Copy address" />
    </span>
  )
}
