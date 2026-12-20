import { useEffect, useState } from 'react'

interface Props {
  /** Exactly what goes on the clipboard. */
  text: string
  label?: string
  /** Read by screen readers instead of the label, e.g. "Copy address". */
  ariaLabel?: string
  className?: string
}

/** Copies `text` and says "Copied!" for a moment. If the browser refuses, shows the text to copy by hand. */
export function CopyButton({ text, label = 'Copy', ariaLabel, className = 'second copy' }: Props) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      prompt('Copy this:', text)
    }
  }
  return (
    <button type="button" className={className} onClick={copy} aria-label={copied ? undefined : ariaLabel}>
      <span aria-live="polite">{copied ? 'Copied!' : label}</span>
    </button>
  )
}
