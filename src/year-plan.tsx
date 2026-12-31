import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { bookCodes, canReadHere, getChapter, type Verse } from './bible-api'
import {
  bibleLink, chapterId, describe, formatDate, newTestament, oldTestament, planDate, planDay, translations,
  yearSchedule, type Chapter, type ReadingSettings, type Translation, type YearDay,
} from './scripture'
import { useDevotional } from './devotionals'
import Logo from './logo'
import type { Reading } from './progress'
import { StreakBadge, StreakCard, type Streak } from './streak'
import './fonts.css'
import './year-plan.css'

export type YearView = 'today' | 'plan' | 'devotional' | 'progress'

const DAYS = 365
const views: [YearView, string][] = [['today', 'Today'], ['plan', 'Plan'], ['devotional', 'Devotional'], ['progress', 'Progress']]

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

export function Tick({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
}

function Check({ checked, label, onChange }: { checked: boolean; label: string; onChange: (checked: boolean) => void }) {
  return (
    <label className="yr-check">
      <input type="checkbox" checked={checked} aria-label={label} onChange={event => onChange(event.currentTarget.checked)} />
      <span aria-hidden="true"><Tick /></span>
    </label>
  )
}

function Lock({ size = 13 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
}

/** Moves keyboard and screen reader focus to the heading when the page changes. */
function PageTitle({ children, id }: { children: ReactNode; id: string }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [id])
  return <h1 ref={heading} tabIndex={-1}>{children}</h1>
}

type Props = {
  view: YearView
  /** The book opened on the shelf, such as GEN, or the date opened in the plan. */
  detail?: string
  streak: Streak
  /** False when someone is reading without having started Bible in a Year. */
  started: boolean
  settings: ReadingSettings
  today: string
  reading: Reading
  signedIn: boolean
  onNavigate: (hash: string) => void
  onAccount: () => void
  /** Starts Bible in a Year today. */
  onStart: () => void
  /** Begins the year again today. With `fresh`, every chapter goes back to unread. */
  onRestart: (fresh: boolean) => void
}

const refs = (day: YearDay) => [...describe(day.old), ...describe(day.new)].join(', ')

export default function YearPlan({ view, detail, streak, started, settings, today, reading, signedIn, onNavigate, onAccount, onStart, onRestart }: Props) {
  const { state, status, chapters, setDay, setChapters, setDevotional } = reading
  const schedule = useMemo(() => yearSchedule(settings.start), [settings.start])
  const completed = useMemo(() => new Set(reading.completed.bible), [reading.completed.bible])
  const current = planDay(settings.start, today)
  const todayDay = Math.min(Math.max(current, 1), DAYS)
  const [picked, setPicked] = useState<number | null>(null)
  const day = picked ?? todayDay
  const missed = useMemo(() => {
    const days: number[] = []
    for (let value = 1; value < Math.min(current, DAYS + 1); value++) if (!completed.has(value)) days.push(value)
    return days
  }, [completed, current])
  const openDay = (value: number) => {
    if (value > todayDay) return
    setPicked(value === todayDay ? null : value)
    onNavigate('year/today')
  }

  const openDevotional = (value: number) => {
    setPicked(value === current ? null : value)
    onNavigate('year/devotional')
  }
  const finished = completed.size === DAYS
  const ending = started && (finished || current > DAYS) ? <YearEnd finished={finished} left={missed.length} onRestart={onRestart} /> : null
  const marks = { open: todayDay, schedule, settings, completed, chapters, devotionals: state.devotionals, setDay, setChapters, setDevotional, onNavigate, openDevotional }

  return (
    <div className="yr">
      <header className="yr-top">
        <div className="yr-shell">
          <a className="yr-brand" href="#today"><Logo size={34} /> Daily Grace</a>
          <nav aria-label="Bible in a Year">
            {views.map(([id, label]) => <a key={id} href={`#year/${id}`} aria-current={view === id ? 'page' : undefined}
              onClick={() => { if (id === 'today') setPicked(null) }}>{label}</a>)}
            <a href="#bible">Bible</a>
          </nav>
          <div className="yr-tools">
            <StreakBadge streak={streak} />
            <button type="button" className="yr-link yr-account" onClick={onAccount}>
              {!signedIn ? 'Save my progress' : status === 'error' ? 'Not saved' : status === 'saving' ? 'Saving…' : 'Account'}
            </button>
          </div>
        </div>
      </header>
      {signedIn && status === 'error' && <p className="yr-alert" role="alert">Your progress is safe in this browser but didn’t reach your account. It will try again when you’re back online or tick another day.</p>}
      {view === 'today' && <Today {...{ marks, day, current, streak, missed, signedIn, onAccount, openDay, ending }} />}
      {view === 'plan' && <Plan key={detail} {...{ marks, date: detail, today, started, current, missed, streak, onStart, ending }} />}
      {view === 'devotional' && <Devotional date={picked === null ? today : planDate(settings.start, picked)} today={today} read={state.devotionals} onRead={setDevotional} />}
      {view === 'progress' && <Shelf {...{ chapters, streak, started, completed, missed, settings, onNavigate, onStart, ending }} open={detail} />}
    </div>
  )
}

function DayRow({ day, marks: { schedule, settings, completed, setDay }, current, openDay }: {
  day: number; marks: Pick<Marks, 'schedule' | 'settings' | 'completed' | 'setDay'>; current: number; openDay: (day: number) => void
}) {
  const date = formatDate(planDate(settings.start, day), { weekday: 'long', month: 'long', day: 'numeric' })
  return (
    <li className="yr-row">
      <button type="button" className="yr-row-text" onClick={() => openDay(day)}>
        <strong>{refs(schedule[day - 1])}</strong>
        <small>{day === current ? 'Today' : date}, day {day}</small>
      </button>
      <Check checked={completed.has(day)} label={`Day ${day} complete`} onChange={done => setDay('bible', day, done)} />
    </li>
  )
}

type Marks = Pick<Reading, 'setDay' | 'setChapters' | 'setDevotional'> & {
  /** The latest day that can be opened. Days after it are locked until they arrive. */
  open: number
  schedule: YearDay[]
  settings: ReadingSettings
  completed: Set<number>
  chapters: Set<number>
  devotionals: string[]
  onNavigate: (hash: string) => void
  openDevotional: (day: number) => void
}

/** One day's readings with their ticks. */
function DayReadings({ day, marks, onNext }: { day: number; marks: Marks; onNext: (day: number) => void }) {
  const { open, schedule, settings, completed, chapters, devotionals, setDay, setChapters, setDevotional, onNavigate, openDevotional } = marks
  const plan = schedule[day - 1]
  const date = planDate(settings.start, day)
  const { devotional } = useDevotional(date)
  const reading = (key: string, name: string, list: Chapter[], index: number) => {
    const ids = list.map(chapterId)
    const count = ids.filter(id => chapters.has(id)).length
    return {
      key, title: describe(list).join(', '), open: () => onNavigate(`read/year/${day}/${index}`), checked: count === ids.length,
      detail: `${name}, ${count && count < ids.length ? `${count} of ${plural(ids.length, 'chapter')} read` : plural(ids.length, 'chapter')}`,
      onChange: (value: boolean) => setChapters(ids, value),
    }
  }
  const firstUnread = plan.old.findIndex(chapter => !chapters.has(chapterId(chapter)))
  const rows = [
    reading('old', 'Old Testament', plan.old, Math.max(firstUnread, 0)),
    ...(plan.new.length ? [reading('new', 'New Testament', plan.new, plan.old.length)] : []),
    {
      key: 'devotional', title: devotional?.title ?? 'Daily devotional', open: () => openDevotional(day), checked: devotionals.includes(date),
      detail: devotional ? `Devotional, ${devotional.reference}` : 'Devotional', onChange: (value: boolean) => setDevotional(date, value),
    },
  ]
  return (
    <>
      <ul>
        {rows.map(row => (
          <li key={row.key} className={`yr-row ribbon ${row.key}`}>
            <button type="button" className="yr-row-text" onClick={row.open}><strong>{row.title}</strong><small>{row.detail}</small></button>
            <Check checked={row.checked} label={`${row.title} read`} onChange={row.onChange} />
          </li>
        ))}
      </ul>
      {completed.has(day) ? (
        <div className="yr-next">
          {day === DAYS ? <strong>You’ve reached the last day of the plan.</strong> : day >= open ? <p className="yr-locked"><Lock size={18} /> Day {day + 1} unlocks tomorrow</p> : <button type="button" className="yr-row-text" onClick={() => onNext(day + 1)}><small>Next, day {day + 1}</small><strong>{refs(schedule[day])}</strong></button>}
          <button type="button" className="yr-outline" onClick={() => setDay('bible', day, false)}>Undo</button>
        </div>
      ) : <button type="button" className="yr-button" onClick={() => setDay('bible', day, true)}>Mark day {day} complete</button>}
    </>
  )
}

/** What comes after the year: reading the Bible again, or a new year for what is left. */
function YearEnd({ finished, left, onRestart }: { finished: boolean; left: number; onRestart: (fresh: boolean) => void }) {
  const [asking, setAsking] = useState(false)
  if (!finished) {
    return (
      <section className="yr-prompt">
        <h2>Your 365 days are over</h2>
        <p>You still have {plural(left, 'day')} to catch up on. You can do them here at any time, or begin a new year today. Chapters you’ve read still count.</p>
        <button type="button" className="yr-button" onClick={() => onRestart(false)}>Begin a new year today</button>
      </section>
    )
  }
  return (
    <section className="yr-prompt">
      <h2>You’ve read the whole Bible</h2>
      <p>{asking ? 'Your Bible Shelf and all your plans will go back to 0. Your streak stays.' : 'Well done. When you’re ready, you can begin again.'}</p>
      <button type="button" className="yr-button" onClick={() => (asking ? onRestart(true) : setAsking(true))}>{asking ? 'Yes, begin again' : 'Read it again'}</button>
      {asking && <button type="button" className="yr-link" onClick={() => setAsking(false)}>Not now</button>}
    </section>
  )
}

function Today({ marks, day, current, streak, missed, signedIn, onAccount, openDay, ending }: {
  marks: Marks; day: number; current: number; streak: Streak; missed: number[]; signedIn: boolean
  onAccount: () => void; openDay: (day: number) => void; ending: ReactNode
}) {
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem('dailyGrace.savePrompt') === 'dismissed' } catch { return false }
  })
  const { settings, completed, onNavigate } = marks
  const done = completed.has(day)
  const date = planDate(settings.start, day)
  const { devotional } = useDevotional(date)
  const firstDay = Math.max(1, Math.min(day <= 7 ? 1 : day - 6, DAYS - 6))
  const later = missed.filter(value => value !== day)

  return (
    <main>
      <div className={done ? 'yr-band done' : 'yr-band'}>
        <div className="yr-shell yr-band-inner">
          <div>
            <p>{formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
            <PageTitle id={`today-${day}`}>Day {day} <span>{done ? 'complete' : `of ${DAYS}`}</span></PageTitle>
          </div>
          <div>
            <p>{streak.today ? `${streak.current} day streak` : streak.current ? `Read today to keep your ${streak.current} day streak` : 'Read today to start a streak'}</p>
            <ul className="yr-week">
              {Array.from({ length: 7 }, (_, i) => firstDay + i).map(value => {
                const itsDate = planDate(settings.start, value)
                const label = formatDate(itsDate, { weekday: 'short' })
                const status = streak.read.has(itsDate) ? 'done' : streak.covered.has(itsDate) ? 'grace' : value < current ? 'missed' : ''
                const locked = value > marks.open
                const spoken = locked ? ', locked' : { done: ', read', grace: ', grace day', missed: ', no reading', '': '' }[status]
                return (
                  <li key={value}>
                    <button type="button" className={status} disabled={locked} aria-current={value === day ? 'date' : undefined} aria-label={`Day ${value}, ${label}${spoken}`} onClick={() => openDay(value)}>
                      {label}<span>{status === 'done' ? <Tick /> : Number(itsDate.slice(8))}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
      </div>

      <div className="yr-shell yr-columns">
        <section aria-labelledby="yr-readings">
          <h2 id="yr-readings">{day === current ? 'Today’s reading' : `Reading for day ${day}`}</h2>
          <DayReadings day={day} marks={marks} onNext={openDay} />
        </section>

        <aside>
          {ending}
          {devotional && <section>
            <h2 className="yr-small">Verse of the day</h2>
            <blockquote>“{devotional.verse}”</blockquote>
            <p className="yr-muted">{devotional.reference}, KJV</p>
          </section>}
          {!signedIn && completed.size > 2 && !dismissed && (
            <section className="yr-prompt">
              <h2>Keep your progress</h2>
              <p>You’ve finished {plural(completed.size, 'day')}. Your reading and your streak are saved only in this browser for now. Add your email to open them on any device.</p>
              <button type="button" className="yr-button" onClick={onAccount}>Save my progress</button>
              <button type="button" className="yr-link" onClick={() => {
                setDismissed(true)
                try { localStorage.setItem('dailyGrace.savePrompt', 'dismissed') } catch { /* It may show again next time. */ }
              }}>Not now</button>
            </section>
          )}
          {!signedIn && (completed.size <= 2 || dismissed) && (
            <section><p className="yr-muted">Your progress and streak are saved in this browser.</p><button type="button" className="yr-link" onClick={onAccount}>Save them to an account</button></section>
          )}
          {later.length > 0 && (
            <section>
              <h2 className="yr-behind">{plural(later.length, 'day')} to catch up</h2>
              <ul>{later.slice(0, 2).map(value => <DayRow key={value} {...{ day: value, marks, current, openDay }} />)}</ul>
              {later.length > 2 && <button type="button" className="yr-link" onClick={() => onNavigate('year/plan')}>See all in your plan</button>}
            </section>
          )}
        </aside>
      </div>
    </main>
  )
}

function Plan({ marks, date, today, started, current, missed, streak, onStart, ending }: {
  marks: Marks; date?: string; today: string; started: boolean; current: number; missed: number[]; streak: Streak; onStart: () => void; ending: ReactNode
}) {
  const { schedule, settings, completed, setDay } = marks
  const inPlan = (value: string) => started && planDay(settings.start, value) >= 1 && planDay(settings.start, value) <= DAYS
  // With nothing chosen the plan shows today, and moves on by itself at midnight.
  const [chosen, setChosen] = useState(() => (date && /^\d{4}-\d{2}-\d{2}$/.test(date) && inPlan(date) && date < today ? date : null))
  const [shown, setShown] = useState<string | null>(null)
  const selected = chosen ?? today
  const month = shown ?? selected.slice(0, 7)
  const [showAll, setShowAll] = useState(false)
  const readings = useRef<HTMLElement>(null)
  const select = (value: string) => {
    setChosen(value === today ? null : value)
    setShown(null)
  }
  const selectDay = (day: number) => {
    select(planDate(settings.start, day))
    readings.current?.scrollIntoView({ block: 'nearest' })
  }

  const [year, number] = month.split('-').map(Number)
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate()
  const offset = (new Date(Date.UTC(year, number - 1, 1)).getUTCDay() + 6) % 7
  const move = (by: number) => setShown(new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7))
  const edges = [today, ...streak.read, ...(started ? [settings.start] : [])].filter(value => value <= today).map(value => value.slice(0, 7)).sort()
  const kept = (value: string) => streak.read.has(value) || streak.covered.has(value)
  const readThisMonth = [...streak.read].filter(value => value.startsWith(month)).length
  const day = planDay(settings.start, selected)

  return (
    <main className="yr-shell">
      <StreakCard streak={streak} today={today} />
      <div className="yr-columns">
        <section>
          <div className="yr-month">
            <div>
              <PageTitle id="plan">{formatDate(`${month}-01`, { month: 'long', year: 'numeric' })}</PageTitle>
              <p className="yr-muted">{plural(readThisMonth, 'day')} read this month</p>
            </div>
            <div className="yr-steps">
              {(month !== today.slice(0, 7) || selected !== today) && <button type="button" className="yr-link" onClick={() => select(today)}>Today</button>}
              <button type="button" className="yr-outline" disabled={month <= edges[0]} onClick={() => move(-1)} aria-label="Previous month">‹</button>
              <button type="button" className="yr-outline" disabled={month >= edges.at(-1)!} onClick={() => move(1)} aria-label="Next month">›</button>
            </div>
          </div>
          <div className="yr-calendar">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(name => <span key={name} aria-hidden="true">{name}</span>)}
            {Array.from({ length }, (_, i) => {
              const value = `${month}-${String(i + 1).padStart(2, '0')}`
              const column = (offset + i) % 7
              const locked = value > today
              const planned = inPlan(value) && !locked
              const complete = planned && completed.has(planDay(settings.start, value))
              const status = streak.read.has(value) ? 'read' : streak.covered.has(value) ? 'grace' : ''
              const joinsBack = status && column > 0 && i > 0 && kept(planDate(value, 0))
              const joinsOn = status && column < 6 && i < length - 1 && kept(planDate(value, 2))
              const behind = planned && !complete && value < today
              return (
                <button key={value} type="button" disabled={locked || (!planned && !status && value !== today)} aria-pressed={value === selected}
                  className={[status, value === today && 'today', joinsBack && 'joins-back', joinsOn && 'joins-on'].filter(Boolean).join(' ')}
                  style={i === 0 ? { gridColumnStart: offset + 1 } : undefined} onClick={() => select(value)}
                  aria-label={`${formatDate(value, { month: 'long', day: 'numeric' })}${value === today ? ', today' : ''}${locked ? ', locked' : ''}${status ? (status === 'read' ? ', read' : ', grace day') : ''}${complete ? ', plan complete' : behind ? ', to catch up' : ''}`}>
                  <span>{i + 1}</span>
                  <small>{complete ? <Tick size={13} /> : behind ? <i /> : locked ? <Lock /> : null}</small>
                </button>
              )
            })}
          </div>
        </section>
        <section ref={readings} className="yr-day">
          {started && inPlan(selected) ? <>
            <h2>{selected === today ? 'Today' : formatDate(selected, { weekday: 'long', month: 'long', day: 'numeric' })}</h2>
            <p className="yr-muted">Day {day} of {DAYS}{completed.has(day) ? ', complete' : ''}</p>
            <DayReadings key={day} day={day} marks={marks} onNext={selectDay} />
          </> : started ? <>
            <h2>{formatDate(selected, { weekday: 'long', month: 'long', day: 'numeric' })}</h2>
            <p className="yr-muted">{selected < settings.start ? 'This was before your plan began.' : 'This is after your 365 days.'}</p>
          </> : <>
            <h2>Bible in a Year</h2>
            <p>Read the Old and New Testaments side by side, three or four chapters a day. Day 1 is today, and chapters you’ve already read will count.</p>
            <button type="button" className="yr-button" onClick={onStart}>Start today</button>
          </>}
          {ending && <div className="yr-block">{ending}</div>}
          {started && missed.length > 0 && <div className="yr-block">
            <h2 className="yr-behind">{plural(missed.length, 'day')} to catch up</h2>
            <ul>{(showAll ? missed : missed.slice(0, 2)).map(value => <DayRow key={value} {...{ day: value, marks: { settings, schedule, completed, setDay }, current, openDay: selectDay }} />)}</ul>
            {missed.length > 2 && <button type="button" className="yr-link" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show fewer' : `Show all ${missed.length}`}</button>}
          </div>}
        </section>
      </div>
    </main>
  )
}

function Devotional({ date, today, read, onRead }: { date: string; today: string; read: string[]; onRead: Reading['setDevotional'] }) {
  const { devotional: entry, failed, retry } = useDevotional(date)
  if (!entry) {
    return (
      <main className="yr-shell yr-devotional">
        {failed ? <div role="alert">
          <p>This devotional didn’t load. Check your connection and try again.</p>
          <button type="button" className="yr-button" onClick={retry}>Try again</button>
        </div> : <p className="yr-muted" role="status">Loading the devotional…</p>}
      </main>
    )
  }
  const { book, chapter, reference, verse, title, devotional, prayer } = entry
  const done = read.includes(date)
  return (
    <main className="yr-shell yr-devotional">
      <p className="yr-muted">{date === today ? 'Today, ' : ''}{formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
      <PageTitle id={`devotional-${date}`}>{reference}</PageTitle>
      <section className="yr-prompt">
        <h2>Bible verse</h2>
        <blockquote>“{verse}”</blockquote>
        <a className="yr-link" href={`#bible/${bookCodes[book]}/${chapter}`}>Read {book} {chapter}</a>
      </section>
      <section>
        <h2>Devotional</h2>
        <h3>{title}</h3>
        <p className="yr-serif">{devotional}</p>
      </section>
      <section>
        <h2>Prayer</h2>
        <p className="yr-serif">{prayer}</p>
      </section>
      {done
        ? <p className="yr-done" role="status"><Tick size={20} /> Completed</p>
        : <button type="button" className="bible-mark" onClick={() => onRead(date, true)}>Mark as read</button>}
    </main>
  )
}

const TOTAL = 1189

/** Rounded down, so it only says 100% when every chapter is read. */
function share(count: number) {
  const percent = Math.floor((count / TOTAL) * 100)
  return count && !percent ? 'Less than 1%' : `${percent}%`
}

function Shelf({ chapters, streak, started, completed, missed, settings, open, onNavigate, onStart, ending }: {
  chapters: Set<number>; streak: Streak; started: boolean; completed: Set<number>
  missed: number[]; settings: ReadingSettings; open?: string; onNavigate: (hash: string) => void; onStart: () => void; ending: ReactNode
}) {
  const shelves = useMemo(() => {
    let first = 1
    return ([['old', 'Old Testament', oldTestament], ['new', 'New Testament', newTestament]] as const).map(([id, name, list]) => {
      const books = list.map(([book, count]) => {
        const ids = Array.from({ length: count }, (_, i) => first + i)
        first += count
        return { book, code: bookCodes[book], count, ids, done: ids.filter(value => chapters.has(value)).length }
      })
      return { id, name, books, total: books.reduce((sum, item) => sum + item.count, 0), done: books.reduce((sum, item) => sum + item.done, 0) }
    })
  }, [chapters])
  const finished = shelves.flatMap(shelf => shelf.books).filter(item => item.done === item.count).length
  const count = chapters.size

  return (
    <main className="yr-shell yr-progress">
      <PageTitle id="progress">Your Bible Shelf</PageTitle>
      <dl className="yr-facts">
        <div><dt>of the Bible read</dt><dd>{share(count)}</dd></div>
        <div><dt>of 1,189 chapters</dt><dd>{count.toLocaleString('en-US')}</dd></div>
        <div><dt>of 66 books finished</dt><dd>{finished}</dd></div>
        <div><dt>day streak</dt><dd>{streak.current}</dd></div>
        <div><dt>{streak.longest === 1 ? 'day' : 'days'} in your longest streak</dt><dd>{streak.longest}</dd></div>
      </dl>
      <progress className="yr-share" value={count} max={TOTAL} aria-label="Share of the Bible read" />
      <p className="yr-muted">Choose a book to see its chapters. A wider book has more of them.</p>
      {shelves.map(shelf => {
        const selected = shelf.books.find(item => item.code === open)
        return (
          <section key={shelf.id} className={shelf.id}>
            <div className="yr-shelf-label"><h2>{shelf.name}</h2><span>{shelf.done} of {shelf.total} chapters</span></div>
            <ul className="yr-shelf">
              {shelf.books.map(({ book, code, count, done }) => (
                <li key={book} className={done === count ? 'finished' : ''} style={{ width: Math.max(24, count * 0.58) }}>
                  <button type="button" title={`${book}: ${done} of ${count} chapters`} aria-label={`${book}: ${done} of ${count} chapters read`} aria-expanded={code === open}
                    onClick={() => window.location.replace(`#year/progress${code === open ? '' : `/${code}`}`)}>
                    {done > 0 && done < count && <i style={{ height: `${(done / count) * 100}%` }} />}
                    <span>{book}</span>
                  </button>
                </li>
              ))}
            </ul>
            {selected && <BookChapters key={selected.code} {...selected} read={chapters} onNavigate={onNavigate} />}
          </section>
        )
      })}
      {ending ? <section className="yr-ending">{ending}</section> : started ? <section>
        <h2 className="yr-strong">{`Your plan ends on ${formatDate(planDate(settings.start, DAYS), { month: 'long', day: 'numeric', year: 'numeric' })}`}</h2>
        <p className="yr-muted">{missed.length ? `Catch up on ${plural(missed.length, 'day')} to be back on schedule.` : 'You’re on schedule.'}</p>
        <button type="button" className="yr-link" onClick={() => onNavigate('year/plan')}>Open my plan</button>
      </section> : <section>
        <h2 className="yr-strong">Read it all in a year</h2>
        <p className="yr-muted">Bible in a Year gives you a few chapters each day. Everything you’ve already read will count.</p>
        <button type="button" className="yr-link" onClick={onStart}>Start the plan</button>
      </section>}
    </main>
  )
}

/** The chapters of the book chosen on the shelf: which are read, and which are left. */
function BookChapters({ book, code, count, ids, done, read, onNavigate }: {
  book: string; code: string; count: number; ids: number[]; done: number; read: Set<number>; onNavigate: (hash: string) => void
}) {
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => { panel.current?.scrollIntoView({ block: 'nearest' }) }, [])
  const next = ids.findIndex(id => !read.has(id)) + 1
  return (
    <div className="yr-book" ref={panel}>
      <div>
        <h3>{book}</h3>
        <p className="yr-muted">{done === count ? `Finished, ${plural(count, 'chapter')}` : `${done} read, ${count - done} left`}</p>
      </div>
      <ol>
        {ids.map((id, i) => (
          <li key={id}><a href={`#bible/${code}/${i + 1}`} className={read.has(id) ? 'read' : ''} aria-label={`${book} ${i + 1}, ${read.has(id) ? 'read' : 'not read yet'}`}>{i + 1}</a></li>
        ))}
      </ol>
      {next > 0 && <button type="button" className="yr-link" onClick={() => onNavigate(`bible/${code}/${next}`)}>Read {book} {next}</button>}
    </div>
  )
}

export function Reader({ chapters, index, translation, sectionEnds, read, onRead, onTranslation, onChapter, onDone, onBack }: {
  chapters: Chapter[]
  index: number
  translation: Translation
  /** Indexes where a reading finishes, such as the last Old Testament chapter of the day. */
  sectionEnds: number[]
  read: Set<number>
  onRead: (chapter: Chapter, done: boolean) => void
  onTranslation?: (translation: Translation) => void
  onChapter: (index: number) => void
  onDone: () => void
  onBack: () => void
}) {
  const { book, chapter } = chapters[index]
  const reference = `${book} ${chapter}`
  const here = canReadHere(translation)
  const name = translations.find(([code]) => code === translation)?.[1]
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ for: string; verses?: Verse[]; failed?: boolean }>({ for: '' })
  const key = `${translation}/${reference}/${attempt}`

  useEffect(() => {
    if (!here) return
    let current = true
    getChapter(book, chapter, translation).then(
      verses => { if (current) setResult({ for: key, verses }) },
      () => { if (current) setResult({ for: key, failed: true }) },
    )
    const following = chapters[index + 1]
    if (following) getChapter(following.book, following.chapter, translation).catch(() => {})
    return () => { current = false }
  }, [here, book, chapter, translation, key, chapters, index])

  const loaded = result.for === key ? result : null
  const last = sectionEnds.includes(index)
  const next = chapters[index + 1]
  const isRead = read.has(chapterId(chapters[index]))
  const finish = last || !next
  return (
    <div className="yr yr-reader">
      <header className="yr-top"><div className="yr-shell"><button type="button" className="yr-link yr-back" onClick={onBack}>‹ Back</button>{onTranslation ? <select aria-label="Translation" value={translation} onChange={event => {
        const match = translations.find(([code]) => code === event.currentTarget.value)
        if (match) onTranslation(match[0])
      }}>{translations.map(([code, name]) => <option key={code} value={code}>{name}{canReadHere(code) ? '' : ' (opens Bible Gateway)'}</option>)}</select> : <span className="yr-muted">{name}</span>}</div></header>
      <main className="yr-shell">
        <nav aria-label="Chapters in this reading">
          <h2 className="yr-small">Chapters</h2>
          {chapters.map((item, i) => <button key={`${item.book} ${item.chapter}`} type="button" aria-current={i === index ? 'page' : undefined} onClick={() => onChapter(i)}><span>{item.book} {item.chapter}</span>{read.has(chapterId(item)) && <><Tick size={16} /><span className="yr-hidden">, read</span></>}</button>)}
        </nav>
        <article aria-busy={here && !loaded}>
          <PageTitle id={reference}>{reference}</PageTitle>
          {!here && <p>{name} is a copyrighted translation, so it opens on Bible Gateway.</p>}
          {!here && <a className="yr-button" href={bibleLink(reference, translation)} target="_blank" rel="noreferrer">Open {reference}</a>}
          {here && !loaded && <p className="yr-muted" role="status">Loading {reference}…</p>}
          {loaded?.failed && <div role="alert"><p>This chapter didn’t load. Check your connection and try again. Your ticks and progress are saved.</p><button type="button" className="yr-button" onClick={() => setAttempt(attempt + 1)}>Try again</button></div>}
          {loaded?.verses?.map(verse => <p className="yr-verse" key={verse.number}><sup>{verse.number}</sup>{verse.text}</p>)}
          {(loaded?.verses || !here) && <>
            <button type="button" className={here ? 'yr-button' : 'yr-outline'} onClick={() => {
              if (!isRead) onRead(chapters[index], true)
              if (finish) onDone()
              else onChapter(index + 1)
            }}>{finish ? (isRead ? 'Done reading' : 'Mark as read and finish') : `${isRead ? 'Next:' : 'Mark as read, then'} ${next.book} ${next.chapter}`}</button>
            {isRead && <button type="button" className="yr-link" onClick={() => onRead(chapters[index], false)}>Mark {reference} as unread</button>}
          </>}
          {loaded?.verses && <p className="yr-credit">{name}, public domain. Text from the Free Use Bible API.</p>}
        </article>
      </main>
    </div>
  )
}
