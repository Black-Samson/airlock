import { useEffect, useState } from 'react'
import { formatClock } from '../format'
import { prefersReducedMotion } from '../hooks'
import { Chamber, Ring } from './Chamber'

type Ending = 'cancel' | 'confirm' | 'timeout'
type Step = 'outside' | 'entering' | 'waiting' | Ending

const TICK = 100
const RING_MS = 6000

interface Story {
  amount: number
  /** Why it waits, shown inside the ring. */
  reason: string
  seconds: number
  /** Whether the receiver may confirm to skip the wait. */
  canConfirm: boolean
  /** What happens if nobody presses a button, and how far the ring runs first. */
  ending: Ending
  at: number
}
const STORIES: Story[] = [
  { amount: 25, reason: 'You’ve never paid this address', seconds: 600, canConfirm: true, ending: 'confirm', at: 0.4 },
  { amount: 900, reason: 'Much more than you usually send', seconds: 86_400, canConfirm: false, ending: 'cancel', at: 0.6 },
  { amount: 40, reason: 'You’ve never paid this address', seconds: 600, canConfirm: true, ending: 'timeout', at: 1 },
]
const CAPTION: Record<Ending, string> = {
  cancel: 'You cancelled. The money is back with you.',
  confirm: 'The receiver confirmed, so it left at once.',
  timeout: 'The wait is over, so the payment goes through.',
}

const isEnding = (s: Step): s is Ending => s in CAPTION

/**
 * Plays three short stories once, then stops. Visitors can pause, pick the
 * ending themselves, or run it again.
 */
export function ChamberDemo() {
  const [playing, setPlaying] = useState(() => !prefersReducedMotion())
  const [step, setStep] = useState<Step>(playing ? 'outside' : 'waiting')
  const [used, setUsed] = useState(playing ? 0 : 0.35)
  const [round, setRound] = useState(0)
  const story = STORIES[round % STORIES.length]
  const ended = isEnding(step)
  const last = round % STORIES.length === STORIES.length - 1

  const next = () => {
    setRound(round + 1)
    setUsed(0)
    setStep('outside')
    setPlaying(true)
  }
  const choose = (ending: Ending) => {
    setStep(ending)
    setPlaying(false) // the visitor has taken over, so leave the result on screen
  }

  useEffect(() => {
    if (!playing) return
    if (step === 'waiting') {
      const timer = setInterval(() => setUsed((u) => Math.min(story.at, u + TICK / RING_MS)), TICK)
      const end = setTimeout(() => setStep(story.ending), Math.max(0, story.at - used) * RING_MS)
      return () => {
        clearInterval(timer)
        clearTimeout(end)
      }
    }
    const timer = setTimeout(
      () => {
        if (step === 'outside') setStep('entering')
        else if (step === 'entering') setStep('waiting')
        else if (last) setPlaying(false)
        else next()
      },
      ended ? 3200 : 1300,
    )
    return () => clearTimeout(timer)
    // `used` is only read when a wait starts or resumes.
  }, [playing, step, round])

  const open =
    step === 'outside' || step === 'entering' || step === 'cancel' ? 'inner' : ended ? 'outer' : undefined
  const left = step === 'timeout' ? 0 : 1 - used
  const waiting = step === 'waiting'
  const mayConfirm = waiting && story.canConfirm
  const caption = ended
    ? CAPTION[step]
    : step === 'outside'
      ? `You send ${story.amount} XLM.`
      : step === 'entering'
        ? 'The payment goes into the airlock.'
        : story.canConfirm
          ? 'It waits here. Nobody has the money yet.'
          : 'It waits here, and the receiver cannot skip it.'

  return (
    <figure className="demo">
      <div className="stage">
        <Chamber open={open}>
          <Ring left={left}>
            <div className={waiting ? 'inside' : 'inside faded'}>
              <strong>{story.amount} XLM</strong>
              <span className="demo-time">{formatClock(left * story.seconds)}</span>
              <span className="reason">{story.reason}</span>
            </div>
          </Ring>
        </Chamber>
        {/* A new key per round, so the next coin appears instead of flying back. */}
        <div key={round} className={`coin ${step}`}>
          <strong>{story.amount}</strong> XLM
        </div>
      </div>
      <figcaption>{caption}</figcaption>
      {/* aria-disabled keeps keyboard focus on a button when it turns grey. */}
      <div className="demo-buttons">
        <button className="stop" aria-disabled={!waiting} onClick={() => waiting && choose('cancel')}>
          Cancel it
        </button>
        <button className="second" aria-disabled={!mayConfirm} onClick={() => mayConfirm && choose('confirm')}>
          Confirm as receiver
        </button>
        {ended && !playing ? (
          <button className="quiet" onClick={next}>
            Run it again
          </button>
        ) : (
          <button className="quiet" onClick={() => setPlaying(!playing)}>
            {playing ? 'Pause' : 'Play'}
          </button>
        )}
      </div>
      <p className="hint">An example. No payment is made.</p>
    </figure>
  )
}
