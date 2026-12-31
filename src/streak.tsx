import { formatDate, planDate } from './scripture'
import './streak.css'

const DAY_MS = 86_400_000
/** A grace day is earned for every week of reading, and two can be held at once. */
const WEEK = 7
const MOST_GRACE = 2
const milestones = [3, 7, 14, 30, 50, 100, 150, 200, 250, 300, 365]

export type Streak = {
  /** Days read in a row, not counting grace days. Today joins once something is read. */
  current: number
  longest: number
  /** Grace days ready to cover a missed day. */
  grace: number
  /** Dates a grace day covered. */
  covered: Set<string>
  /** Dates with some reading. */
  read: Set<string>
  /** True once something has been read today. */
  today: boolean
}

/**
 * Works the streak out from the dates with reading, so every device agrees. A
 * missed day uses a grace day if there is one; otherwise the streak starts over.
 */
export function streakFrom(active: string[], today: string): Streak {
  const read = new Set(active.filter(date => date <= today))
  const covered = new Set<string>()
  let current = 0
  let longest = 0
  let grace = 0
  if (read.size) {
    const last = Date.parse(today)
    for (let time = Date.parse([...read].sort()[0]); time <= last; time += DAY_MS) {
      const date = new Date(time).toISOString().slice(0, 10)
      if (read.has(date)) {
        current++
        longest = Math.max(longest, current)
        if (current % WEEK === 0) grace = Math.min(grace + 1, MOST_GRACE)
      } else if (date !== today && current) {
        if (grace) {
          grace--
          covered.add(date)
        } else current = 0
      }
    }
  }
  return { current, longest, grace, covered, read, today: read.has(today) }
}

export const nextMilestone = (count: number) => milestones.find(value => value > count) ?? (Math.floor(count / 100) + 1) * 100

const days = (count: number) => `${count.toLocaleString('en-US')} ${count === 1 ? 'day' : 'days'}`

export function Flame({ size = 22, lit = true }: { size?: number; lit?: boolean }) {
  return (
    <svg className={lit ? 'flame lit' : 'flame'} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12.4 2.2c.7 3.9 5.9 6.3 5.9 12a6.3 6.3 0 0 1-12.6 0c0-2.6 1.3-4.3 2.7-5.9.2 1.7.9 2.6 1.9 3 0-3.4.4-6.3 2.1-9Z" fill={lit ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    </svg>
  )
}

/** The streak in the header. The flame lights up once today's reading has begun. */
export function StreakBadge({ streak }: { streak: Streak }) {
  const label = `${streak.current} day streak. ${streak.today ? 'You’ve read today.' : streak.current ? 'Read today to keep it.' : 'Read today to start one.'}`
  return <a className={streak.today ? 'streak-badge lit' : 'streak-badge'} href="#year/plan" title={label} aria-label={label}><Flame lit={streak.today} />{streak.current}</a>
}

/** Monday to Sunday of this week, with the days that count towards the streak. */
export function StreakWeek({ streak, today }: { streak: Streak; today: string }) {
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7
  return (
    <ol className="streak-week">
      {Array.from({ length: 7 }, (_, i) => planDate(today, i - weekday + 1)).map(date => {
        const status = streak.read.has(date) ? 'read' : streak.covered.has(date) ? 'grace' : ''
        return (
          <li key={date} className={`${status}${date === today ? ' now' : ''}`}>
            {formatDate(date, { weekday: 'short' })}
            <span>{status ? <Flame size={20} lit={status === 'read'} /> : Number(date.slice(8))}</span>
            {status && <span className="yr-hidden">{status === 'read' ? 'read' : 'covered by a grace day'}</span>}
          </li>
        )
      })}
    </ol>
  )
}

/** The streak at the top of the plan. */
export function StreakCard({ streak, today }: { streak: Streak; today: string }) {
  const { current, longest, grace } = streak
  const goal = nextMilestone(current)
  return (
    <section className="streak-card" aria-labelledby="streak-title">
      <Flame size={76} lit={streak.today} />
      <div className="streak-main">
        <h2 id="streak-title">{current.toLocaleString('en-US')} day streak</h2>
        <p>{streak.today ? `You’ve read today. ${days(goal - current)} more to reach ${goal}.`
          : current ? 'Read a chapter or today’s devotional before midnight to keep it.'
            : longest ? 'Read a chapter or today’s devotional to start again.' : 'Read a chapter or today’s devotional to start one.'}</p>
        <progress value={current} max={goal} aria-label={`${current} of ${goal} days`} />
      </div>
      <dl>
        <div><dt>Longest streak</dt><dd>{days(longest)}</dd></div>
        <div><dt>Grace days ready</dt><dd>{grace} of {MOST_GRACE}</dd></div>
      </dl>
    </section>
  )
}

/** Shown once a day, when the first reading of the day adds to the streak. */
export function StreakReached({ streak, today, onClose }: { streak: Streak; today: string; onClose: () => void }) {
  const { current } = streak
  const goal = nextMilestone(current)
  const before = streakFrom([...streak.read].filter(date => date !== today), today)
  return (
    <div className="streak-reached">
      <Flame size={112} />
      <h2 id="panel-title">{current.toLocaleString('en-US')} day streak</h2>
      <p>{current === 1 ? 'You’ve begun. Read again tomorrow to make it 2.'
        : milestones.includes(current) || current % 100 === 0 ? `You’ve reached ${days(current)} in God’s word. Next is ${goal}.`
          : `${days(goal - current)} more to reach ${goal}.`}</p>
      <StreakWeek streak={streak} today={today} />
      {streak.grace > before.grace && <p className="streak-earned"><strong>You earned a grace day.</strong> It will keep your streak if you miss a day.</p>}
      <button type="button" className="primary panel-action" onClick={onClose}>Continue</button>
    </div>
  )
}
