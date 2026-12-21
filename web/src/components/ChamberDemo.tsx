import { useEffect, useState } from 'react'
import { formatClock } from '../format'
import { prefersReducedMotion } from '../hooks'
import { Ring } from './Chamber'

type Ending = 'cancel' | 'confirm' | 'timeout'
type Step = 'outside' | 'entering' | 'waiting' | Ending

const TICK = 100
/**
 * One round takes 12 seconds: a 1 s gap, the coin goes in (2 s), waits (4 s), leaves (2 s), and the result
 * stays (3 s). Each caption stays at least 3 s: the first covers the gap and the way in, the last the way out
 * and the result.
 */
const STEP_MS = { outside: 1000, entering: 2000, waiting: 4000, ending: 5000 }

interface Story {
  amount: number
  /** Why it waits, shown inside the ring. */
  reason: string
  seconds: number
  canConfirm: boolean
  ending: Ending
  /** How much of the wait has passed when the story ends. */
  at: number
}
/** One story per ending, played in a loop. */
const STORIES: Story[] = [
  { amount: 900, reason: 'Much more than usual', seconds: 86_400, canConfirm: false, ending: 'cancel', at: 0.45 },
  { amount: 25, reason: 'New address', seconds: 600, canConfirm: true, ending: 'confirm', at: 0.4 },
  { amount: 40, reason: 'New address', seconds: 600, canConfirm: true, ending: 'timeout', at: 1 },
]
const CAPTION: Record<Ending, string> = {
  cancel: 'You cancelled. The money is back with you.',
  confirm: 'The receiver confirmed, so it left at once.',
  timeout: 'The wait ran out, so the payment left by itself.',
}
const OUTCOME: Record<Ending, string> = { cancel: 'You cancel', confirm: 'The receiver confirms', timeout: 'The wait runs out' }

const isEnding = (s: Step): s is Ending => s in CAPTION

function Person({ label }: { label: string }) {
  return (
    <div className="demo-person">
      <span className="demo-avatar" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <circle cx="12" cy="8.5" r="4" />
          <path d="M4.5 20.5c0-4.1 3.4-6.5 7.5-6.5s7.5 2.4 7.5 6.5z" />
        </svg>
      </span>
      <span>{label}</span>
    </div>
  )
}

/**
 * Loops through the three endings, 12 seconds each: You on the left, the airlock in the middle, the
 * receiver on the right, and a coin that travels between them. Visitors can pause it or jump to an
 * ending. With reduced motion it shows a still picture until the visitor presses Play.
 */
export function ChamberDemo() {
  const [paused, setPaused] = useState(prefersReducedMotion)
  const [round, setRound] = useState(paused ? 1 : 0)
  const [step, setStep] = useState<Step>(paused ? 'waiting' : 'outside')
  const [used, setUsed] = useState(paused ? 0.35 : 0)
  const story = STORIES[round % STORIES.length]
  const ended = isEnding(step)

  const next = () => {
    setRound((r) => r + 1)
    setUsed(0)
    setStep('outside')
  }
  /** Shows one of the three stories: from the start when playing, as a still picture when paused. */
  const jump = (index: number) => {
    setRound((r) => r - (r % STORIES.length) + index + STORIES.length) // a new number, so the coin appears anew
    setUsed(paused ? 0.35 : 0)
    setStep(paused ? 'waiting' : 'outside')
  }
  const toggle = () => {
    if (paused && ended) next() // start the next story at once instead of waiting on an old result
    setPaused(!paused)
  }

  useEffect(() => {
    if (paused) return
    if (step === 'waiting') {
      const perTick = (story.at * TICK) / STEP_MS.waiting
      const timer = setInterval(() => setUsed((u) => Math.min(story.at, u + perTick)), TICK)
      const end = setTimeout(() => setStep(story.ending), ((story.at - used) / story.at) * STEP_MS.waiting)
      return () => {
        clearInterval(timer)
        clearTimeout(end)
      }
    }
    const timer = setTimeout(
      () => {
        if (step === 'outside') setStep('entering')
        else if (step === 'entering') setStep('waiting')
        else next()
      },
      ended ? STEP_MS.ending : STEP_MS[step as 'outside' | 'entering'],
    )
    return () => clearTimeout(timer)
    // `used` is only read when a wait starts or resumes.
  }, [paused, step, round])

  // The inner door leads back to you, the outer one on to the receiver.
  const inner = step === 'outside' || step === 'entering' || step === 'cancel'
  const outer = step === 'confirm' || step === 'timeout'
  const left = 1 - used
  const caption = ended
    ? CAPTION[step]
    : step === 'outside' || step === 'entering'
      ? `You send ${story.amount} XLM. It goes into the airlock.`
      : story.canConfirm
        ? 'It waits here. Nobody has the money yet.'
        : 'It waits here, and the receiver cannot skip it.'

  return (
    <figure className="demo">
      <span className="demo-tag">Example</span>
      <div className="demo-track">
        <Person label="You" />
        <span className="demo-line" aria-hidden="true" />
        <div className="demo-box">
          <span className={`demo-door inner ${inner ? 'open' : ''}`} aria-hidden="true" />
          <span className={`demo-door outer ${outer ? 'open' : ''}`} aria-hidden="true" />
          <Ring left={left}>
            <strong>{story.amount} XLM</strong>
            <span className="demo-time">{formatClock(left * story.seconds)}</span>
            <span className="reason">{story.reason}</span>
          </Ring>
        </div>
        <span className="demo-line" aria-hidden="true" />
        <Person label="Receiver" />
        {/* A new key per round, so the next coin appears instead of flying back. */}
        <div key={round} className={`coin ${step}`} aria-hidden="true">
          {story.amount}
        </div>
      </div>
      <figcaption>{caption}</figcaption>
      <div className="demo-controls">
        <div className="demo-dots" role="group" aria-label="Endings">
          {STORIES.map((s, i) => (
            <button
              key={s.ending}
              type="button"
              className="dot"
              aria-label={`Show ending ${i + 1} of ${STORIES.length}: ${OUTCOME[s.ending]}`}
              aria-current={i === round % STORIES.length ? 'true' : undefined}
              onClick={() => jump(i)}
            />
          ))}
        </div>
        <button
          className="quiet demo-play"
          type="button"
          onClick={toggle}
          aria-label={paused ? 'Play the example' : 'Pause the example'}
          title={paused ? 'Play' : 'Pause'}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {paused ? <path d="M8 5v14l11-7z" /> : <path d="M7 5h4v14H7zM13 5h4v14h-4z" />}
          </svg>
        </button>
      </div>
    </figure>
  )
}
