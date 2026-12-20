const KEY = 'airlock.contact-names'
type Names = Record<string, string>

/**
 * Names for contacts. The blockchain is public, so names stay in this browser
 * and only the addresses are in the contract.
 */
export function readNames(): Names {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Names
  } catch {
    return {}
  }
}

export function saveName(address: string, name: string) {
  const names = readNames()
  if (name) names[address] = name
  else delete names[address]
  localStorage.setItem(KEY, JSON.stringify(names))
}
