import { useEffect, useState } from 'react'
import { formatClock } from '../format'
import { prefersReducedMotion } from '../hooks'
import { Chamber, Ring } from './Chamber'

type Ending = 'cancel' | 'confirm' | 'timeout'
type Step = 'outside' | 'entering' | 'waiting' | Ending

const TICK = 100
/**
 * One round takes 12 seconds: a 1 s gap, the coin goes in (2 s), waits (4 s), leaves (2 s), and the result
 * stays (3 s). Each caption stays at least 3 s: the first covers the gap and the way in, the last the way out
 * and the result.
 */
const STEP_MS = { outside: 1000, entering: 2000, waiting: 4000, ending: 5000 }
/** After the visitor picks an ending, it stays on screen as long as a played one. */
const CHOICE_MS = STEP_MS.ending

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
/** One story per ending, played in a loop. */
const STORIES: Story[] = [
  { amount: 900, reason: 'Much more than you usually send', seconds: 86_400, canConfirm: false, ending: 'cancel', at: 0.45 },
  { amount: 25, reason: 'You’ve never paid this address', seconds: 600, canConfirm: true, ending: 'confirm', at: 0.4 },
  { amount: 40, reason: 'You’ve never paid this address', seconds: 600, canConfirm: true, ending: 'timeout', at: 1 },
]
const CAPTION: Record<Ending, string> = {
  cancel: 'You cancelled. The money is back with you.',
  confirm: 'The receiver confirmed, so it left at once.',
  timeout: 'The wait ran out, so the payment left by itself.',
}
/** What the ring says once the payment has gone one way or the other. */
const RING: Record<Ending, [string, string]> = {
  cancel: ['Cancelled', 'Back with you'],
  confirm: ['Confirmed', 'Paid at once'],
  timeout: ['Wait over', 'Paid by itself'],
}

const OUTCOME: Record<Ending, string> = { cancel: 'You cancel', confirm: 'The receiver confirms', timeout: 'The wait runs out' }

const isEnding = (s: Step): s is Ending => s in CAPTION

/**
 * Loops through the three endings, about 7 seconds each. Visitors can pause it, or pick an ending
 * themselves: their choice stays on screen for a moment, then the loop goes on. With reduced motion
 * it shows a still picture until the visitor presses Play.
 */
export function ChamberDemo() {
  const [paused, setPaused] = useState(prefersReducedMotion)
  const [round, setRound] = useState(paused ? 1 : 0)
  const [step, setStep] = useState<Step>(paused ? 'waiting' : 'outside')
  const [used, setUsed] = useState(paused ? 0.35 : 0)
  /** True while the visitor's own choice is on screen. */
  const [chosen, setChosen] = useState(false)
  const story = STORIES[round % STORIES.length]
  const ended = isEnding(step)

  const next = () => {
    setRound((r) => r + 1)
    setUsed(0)
    setStep('outside')
    setChosen(false)
  }
  const choose = (ending: Ending) => {
    setStep(ending)
    setChosen(true)
  }
  /** Shows one of the three stories: from the start when playing, as a still picture when paused. */
  const jump = (index: number) => {
    setRound((r) => r - (r % STORIES.length) + index + STORIES.length) // a new number, so the coin appears anew
    setUsed(paused ? 0.35 : 0)
    setStep(paused ? 'waiting' : 'outside')
    setChosen(false)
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
      chosen ? CHOICE_MS : ended ? STEP_MS.ending : STEP_MS[step as 'outside' | 'entering'],
    )
    return () => clearTimeout(timer)
    // `used` is only read when a wait starts or resumes.
  }, [paused, step, round, chosen])

  const open =
    step === 'outside' || step === 'entering' || step === 'cancel' ? 'inner' : ended ? 'outer' : undefined
  const left = step === 'timeout' ? 0 : 1 - used
  const waiting = step === 'waiting'
  const mayConfirm = waiting && story.canConfirm
  const caption = ended
    ? CAPTION[step]
    : step === 'outside' || step === 'entering'
      ? `You send ${story.amount} XLM. It goes into the airlock.`
      : story.canConfirm
          ? 'It waits here. Nobody has the money yet.'
          : 'It waits here, and the receiver cannot skip it.'

  return (
    <figure className="demo">
      <div className="stage">
        <Chamber open={open}>
          <Ring left={left}>
            {ended ? (
              <div className="inside" key={step}>
                <strong className="demo-result">{RING[step][0]}</strong>
                <span className="reason">{RING[step][1]}</span>
              </div>
            ) : (
              <div className={waiting ? 'inside' : 'inside faded'}>
                <strong>{story.amount} XLM</strong>
                <span className="demo-time">{formatClock(left * story.seconds)}</span>
                <span className="reason">{story.reason}</span>
              </div>
            )}
          </Ring>
        </Chamber>
        {/* A new key per round, so the next coin appears instead of flying back. */}
        <div key={round} className={`coin ${step}`}>
          <strong>{story.amount}</strong> XLM
        </div>
      </div>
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
      <figcaption>{caption}</figcaption>
      {/* aria-disabled keeps keyboard focus on a button when it turns grey. */}
      <div className="demo-buttons">
        <button className="stop" aria-disabled={!waiting} onClick={() => waiting && choose('cancel')}>
          Cancel it
        </button>
        <button className="second" aria-disabled={!mayConfirm} onClick={() => mayConfirm && choose('confirm')}>
          Confirm as receiver
        </button>
      </div>
      <p className="hint">An example. No payment is made.</p>
    </figure>
  )
}
