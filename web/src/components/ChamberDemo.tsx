import { useEffect, useState } from 'react'
import { formatClock } from '../format'
import { prefersReducedMotion } from '../hooks'
import { Chamber, Ring } from './Chamber'

type Ending = 'cancel' | 'confirm' | 'timeout'
type Step = 'outside' | 'entering' | 'waiting' | Ending

const EXAMPLE_WAIT = 600 // the ring stands for 10 minutes
const TICK = 100
const RING_MS = 6000
/** How far the ring runs before each ending, when nobody presses a button. */
const STORY: { ending: Ending; at: number }[] = [
  { ending: 'cancel', at: 0.6 },
  { ending: 'confirm', at: 0.35 },
  { ending: 'timeout', at: 1 },
]
const CAPTION: Record<Step, string> = {
  outside: 'You send 25 XLM to a new address.',
  entering: 'The payment goes into the airlock.',
  waiting: 'It waits here. Nobody has the money yet.',
  cancel: 'You cancelled. The money is back with you.',
  confirm: 'The receiver confirmed, so it left at once.',
  timeout: 'The wait is over, so the payment goes through.',
}

const isEnding = (s: Step): s is Ending => s === 'cancel' || s === 'confirm' || s === 'timeout'

/** A small story on a loop. Visitors can pause it or pick the ending themselves. */
export function ChamberDemo() {
  const [playing, setPlaying] = useState(() => !prefersReducedMotion())
  const [step, setStep] = useState<Step>(playing ? 'outside' : 'waiting')
  const [used, setUsed] = useState(playing ? 0 : 0.35)
  const [round, setRound] = useState(0)
  const story = round % STORY.length

  useEffect(() => {
    if (!playing) return
    if (step === 'waiting') {
      const { ending, at } = STORY[story]
      const timer = setInterval(() => setUsed((u) => Math.min(at, u + TICK / RING_MS)), TICK)
      const end = setTimeout(() => setStep(ending), Math.max(0, at - used) * RING_MS)
      return () => {
        clearInterval(timer)
        clearTimeout(end)
      }
    }
    const next = setTimeout(
      () => {
        if (step === 'outside') setStep('entering')
        else if (step === 'entering') setStep('waiting')
        else {
          setRound((r) => r + 1)
          setUsed(0)
          setStep('outside')
        }
      },
      isEnding(step) ? 3200 : 1300,
    )
    return () => clearTimeout(next)
    // `used` is only read when a wait starts or resumes.
  }, [playing, step, story])

  const open =
    step === 'outside' || step === 'entering' || step === 'cancel' ? 'inner' : isEnding(step) ? 'outer' : undefined
  const left = step === 'timeout' ? 0 : 1 - used

  return (
    <figure className="demo">
      <div className="stage">
        <Chamber open={open}>
          <Ring left={left}>
            <span className={step === 'waiting' ? '' : 'faded'}>{formatClock(left * EXAMPLE_WAIT)}</span>
          </Ring>
        </Chamber>
        {/* A new key per round, so the next coin appears instead of flying back. */}
        <div key={round} className={`coin ${step}`}>
          <strong>25</strong> XLM
        </div>
      </div>
      <figcaption>{CAPTION[step]}</figcaption>
      <div className="demo-buttons">
        <button className="stop" onClick={() => setStep('cancel')}>
          Cancel it
        </button>
        <button className="second" onClick={() => setStep('confirm')}>
          Confirm as receiver
        </button>
        <button className="quiet" onClick={() => setPlaying(!playing)}>
          {playing ? 'Pause' : 'Play'}
        </button>
      </div>
      <p className="hint">An example. No payment is made.</p>
    </figure>
  )
}
