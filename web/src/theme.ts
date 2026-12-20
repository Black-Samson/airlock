import { useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

/** index.html uses the same key, to set the colours before the page is drawn. */
const KEY = 'airlock.theme'
const device = matchMedia('(prefers-color-scheme: dark)')

const readChoice = (): Theme | null => {
  const saved = localStorage.getItem(KEY)
  return saved === 'light' || saved === 'dark' ? saved : null
}

/** Follows the device until the visitor chooses, then remembers that choice in this browser. */
export function useTheme() {
  const [choice, setChoice] = useState(readChoice)
  const [deviceDark, setDeviceDark] = useState(device.matches)
  const theme: Theme = choice ?? (deviceDark ? 'dark' : 'light')

  useEffect(() => {
    const update = () => setDeviceDark(device.matches)
    device.addEventListener('change', update)
    return () => device.removeEventListener('change', update)
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    localStorage.setItem(KEY, next)
    setChoice(next)
  }
  return { theme, toggle }
}
