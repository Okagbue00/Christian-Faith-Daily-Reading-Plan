import { useEffect, useMemo, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import Account, { supabase } from './account'
import { bookCodes } from './bible-api'
import Logo from './logo'
import Bible from './bible'
import CustomPlanEditor from './custom-plan'
import { useDevotional } from './devotionals'
import { customDay, customDays, useReading, type CustomPlan, type FinishedBooks } from './progress'
import { chapterId, chaptersFor, describe, library, localDate, planDate, planDay, plans, yearSchedule, type Chapter, type Plan } from './scripture'
import SignIn from './sign-in'
import { StreakBadge, StreakReached, streakFrom } from './streak'
import YearPlan, { Reader, type YearView } from './year-plan'

type IconName = 'book' | 'sun' | 'calendar' | 'arrow' | 'chevron' | 'clock' | 'cross' | 'leaf' | 'progress' | 'scroll' | 'lamp' | 'pencil' | 'close' | 'check' | 'external'

const paths: Record<IconName, React.ReactNode> = {
  book: <><path d="M12 6.5C9 4 5.5 4 2.5 5v13.5c3-1 6.5-1 9.5 1.5 3-2.5 6.5-2.5 9.5-1.5V5c-3-1-6.5-1-9.5 1.5Z" /><path d="M12 6.5V20M6 9c1-.1 2 .1 3 .5m-3 3c1-.1 2 .1 3 .5m6-3.5c1-.4 2-.6 3-.5m-3 4c1-.4 2-.6 3-.5" /></>,
  sun: <><path d="M3 18h18M7 18a5 5 0 1 1 10 0M12 3v3M4 8l2 2m14-2-2 2M2 14l2 .5m18-.5-2 .5" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="16" rx="2" /><path d="M7.5 3v4m9-4v4m-13 3h17" /></>,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
  chevron: <path d="m9 6 6 6-6 6" />,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  cross: <path d="M10 3h4v5h5v4h-5v9h-4v-9H5V8h5Z" />,
  leaf: <><path d="M5.5 18.5C2 11 8 6 20 4c.5 10-4 17-12 15M4 21l11-11" /></>,
  progress: <><path d="M4 19.5h16M7 15v-4m5 4V5m5 10V8" /></>,
  scroll: <><path d="M7 4h11a2 2 0 0 1 2 2v2h-4M7 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-1" /><path d="M16 8V6a2 2 0 0 1 2-2M8.5 9h4.500m-4.5 4h6" /></>,
  lamp: <><path d="M9 18h6m-5 3h4" /><path d="M8.5 15.5a6.5 6.5 0 1 1 7 0c-.4.3-.5.6-.5 1V18H9v-1.5c0-.4-.1-.7-.5-1Z" /></>,
  pencil: <><path d="M4 20l1-4.500L16.5 4a2.1 2.1 0 0 1 3 3L8 18.500Z" /><path d="m14.5 6 3 3" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  check: <path d="m5 12 4 4L19 6" />,
  external: <><path d="M13 5h6v6m0-6-8 8m-2-6H5v12h12v-4" /></>,
}

function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

type PlanChoice = Plan['id'] | 'custom'
type PlanView = { id: PlanChoice; tag: string; title: string; icon: IconName; days: number; description: string; chapters: (day: number) => Chapter[] }

const planViews: PlanView[] = plans.map(plan => ({ ...plan, chapters: day => chaptersFor(plan, day) }))

function customView(plan: CustomPlan): PlanView {
  const count = plan.chapters.length
  return {
    id: 'custom', tag: 'YOUR OWN PLAN', title: plan.name, icon: 'pencil', days: customDays(plan),
    description: `${count.toLocaleString('en-US')} ${count === 1 ? 'chapter' : 'chapters'} you chose, ${plan.perDay} a day.`,
    chapters: day => customDay(plan, day).map(id => library[id - 1]),
  }
}

type Panel = { name: 'devotional' } | { name: 'progress' } | { name: 'account' } | { name: 'plan'; id: PlanChoice } | { name: 'streak'; back: Panel | null }

/** The part of the address after "#", so the browser's back button works between pages. */
function useHash() {
  const [hash, setHash] = useState(() => window.location.hash.slice(1))
  useEffect(() => {
    const update = () => setHash(window.location.hash.slice(1))
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  return hash
}

/** Remembers a guest who is reading without an account because none could be created. */
const GUEST_KEY = 'dailyGrace.guest'
function browserGuest(value?: boolean) {
  try {
    if (value === true) localStorage.setItem(GUEST_KEY, 'yes')
    if (value === false) localStorage.removeItem(GUEST_KEY)
    return localStorage.getItem(GUEST_KEY) === 'yes'
  } catch {
    return Boolean(value)
  }
}

/** A short note when a book of the Bible is finished. It leaves by itself. */
function Finished({ books, onClose }: { books: FinishedBooks | null; onClose: () => void }) {
  useEffect(() => {
    if (!books) return
    const timer = window.setTimeout(onClose, 9000)
    return () => window.clearTimeout(timer)
  }, [books, onClose])
  const names = books && (books.names.length < 3 ? books.names.join(' and ') : `${books.names.length} books`)
  return (
    <div role="status">
      {books && <div className="book-finished">
        <Logo size={34} />
        <p>{books.left
          ? <><strong>You finished {names}.</strong> {books.left} {books.left === 1 ? 'book' : 'books'} to go.</>
          : <><strong>You finished {names}.</strong> You’ve now read the whole Bible.</>}</p>
        <button type="button" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
      </div>}
    </div>
  )
}

const go = (hash: string) => { window.location.hash = hash }

export default function App() {
  const [date, setDate] = useState(() => new Date())
  const [panel, setPanel] = useState<Panel | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [offlineGuest, setOfflineGuest] = useState(() => browserGuest())
  /** True once sign-in has taken too long to answer, as on a poor connection. */
  const [slow, setSlow] = useState(false)
  /** True after signing out, so the sign-in page shows even with no connection. */
  const [left, setLeft] = useState(false)
  const [online, setOnline] = useState(() => navigator.onLine)
  const [activeNav, setActiveNav] = useState<'today' | 'plans'>('today')
  const hash = useHash()
  const reading = useReading(session)
  /** Signed in with an email, rather than as a guest. */
  const member = Boolean(session && !session.user.is_anonymous)
  const { completed, chapters: chaptersRead, finished, clearFinished, reached, clearReached } = reading
  const { settings, custom } = reading.state
  const ownPlan = useMemo(() => custom && customView(custom), [custom])
  const allPlans = ownPlan ? [...planViews, ownPlan] : planViews
  const [deleting, setDeleting] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const today = localDate(date)
  const streak = useMemo(() => streakFrom(reading.state.active, today), [reading.state.active, today])
  const { devotional, failed: devotionalFailed, retry: retryDevotional } = useDevotional(today)
  const dateLabel = date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
  const selectedPlan = panel?.name === 'plan' ? allPlans.find(plan => plan.id === panel.id) ?? null : null
  const selectedDays = selectedPlan ? completed[selectedPlan.id] : []
  const done = selectedDays.length
  const nextDay = selectedPlan ? (Array.from({ length: selectedPlan.days }, (_, i) => i + 1).find(day => !selectedDays.includes(day)) ?? null) : null

  useEffect(() => {
    // Moves everything on to the new day at midnight, and when a sleeping tab is reopened.
    const refresh = () => setDate(new Date())
    const timer = window.setInterval(refresh, 30_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session)
      setAuthReady(true)
      if (session) {
        setOfflineGuest(browserGuest(false))
        setLeft(false)
      }
      if (session && !session.user.is_anonymous && event !== 'TOKEN_REFRESHED' && event !== 'USER_UPDATED') setPanel(current => (current?.name === 'account' ? null : current))
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 3000)
    const update = () => {
      setOnline(navigator.onLine)
      // Picks the account up again when the connection returns.
      if (navigator.onLine) void supabase.auth.getSession().catch(() => {})
    }
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  // A window belongs to the page it was opened on, so moving to another page closes it.
  const keepPanel = useRef(false)
  useEffect(() => {
    if (!keepPanel.current) setPanel(current => (current?.name === 'streak' ? current : null))
    keepPanel.current = false
  }, [hash])

  // The first reading of the day opens the streak, then returns to whatever was open.
  useEffect(() => {
    if (!reached) return
    clearReached()
    setPanel(back => ({ name: 'streak', back: back?.name === 'streak' ? null : back }))
  }, [reached, clearReached])

  useEffect(() => {
    const element = dialog.current
    if (panel && element && !element.open) element.showModal()
    if (!panel && element?.open) element.close()
  }, [panel])

  const [section, first, second, third] = hash.split('/')
  const readingRoute = useMemo(() => {
    if (section !== 'read') return null
    const day = Number(second)
    const plan = first === 'year' ? planViews[0] : first === 'custom' ? ownPlan : planViews.find(plan => plan.id === first)
    if (!plan || !Number.isInteger(day) || day < 1 || day > plan.days || (first === 'year' && (!settings || day > Math.max(planDay(settings.start, today), 1)))) return null
    if (first === 'year' && settings) {
      const parts = yearSchedule(settings.start)[day - 1]
      return { plan, day, chapters: [...parts.old, ...parts.new], ends: [parts.old.length - 1, ...(parts.new.length ? [parts.old.length] : [])] }
    }
    const chapters = plan.chapters(day)
    return { plan, day, chapters, ends: [chapters.length - 1] }
  }, [section, first, second, settings, today, ownPlan])

  function openPlan(id: PlanChoice) {
    if (id !== 'bible') {
      setDeleting(false)
      return setPanel({ name: 'plan', id })
    }
    setPanel(null)
    if (settings) go('year/today')
    else startYear()
  }

  /** Returns to the plans with one of them open. */
  function toPlan(id: PlanChoice) {
    keepPanel.current = section !== 'plans'
    go('plans')
    openPlan(id)
  }

  function tickDay(plan: PlanView, day: number, value: boolean) {
    if (plan.id === 'custom') reading.setCustomChapters(plan.chapters(day).map(chapterId), value)
    else reading.setDay(plan.id, day, value)
  }

  function startYear() {
    reading.setSettings({ start: today, translation: 'KJV' })
    go('year/today')
  }

  const yearViews: YearView[] = ['today', 'plan', 'devotional', 'progress']
  const yearView = section === 'year' ? (yearViews.find(view => view === first) ?? 'today') : null

  function page() {
    if (section === 'bible') return <Bible code={first} chapter={second} preferred={settings?.translation ?? 'KJV'} reading={reading} streak={streak} onNavigate={go} />
    if (readingRoute) {
      const { plan, day, chapters, ends } = readingRoute
      const index = Math.min(Math.max(Number(third) || 0, 0), chapters.length - 1)
      const isYear = plan.id === 'bible'
      const leave = () => {
        if (isYear && settings) {
          const now = planDay(settings.start, today)
          return go(day === now || (day === 365 && now > 365) ? 'year/today' : `year/plan/${planDate(settings.start, day)}`)
        }
        toPlan(plan.id)
      }
      return <Reader
        chapters={chapters}
        index={index}
        translation={isYear ? (settings?.translation ?? 'KJV') : 'KJV'}
        sectionEnds={ends}
        onChapter={value => window.location.replace(`#read/${first}/${day}/${value}`)}
        onBack={leave}
        onDone={() => {
          // Chapters read earlier need no new mark, so finishing the last one finishes the day.
          if (!isYear && plan.id !== 'custom' && index === chapters.length - 1 && chapters.slice(0, -1).every(item => chaptersRead.has(chapterId(item)))) reading.setDay(plan.id, day, true)
          leave()
        }}
        onTranslation={isYear && settings ? translation => reading.setSettings({ ...settings, translation }) : undefined}
        read={plan.id === 'custom' ? new Set(custom?.done) : chaptersRead}
        onRead={(chapter, value) => {
          if (plan.id === 'custom') return reading.setCustomChapters([chapterId(chapter)], value)
          reading.setChapters([chapterId(chapter)], value)
          // Marking the last chapter of a day finishes that day of the plan.
          const others = chapters.filter(item => item !== chapter)
          if (value && !isYear && others.every(item => chaptersRead.has(chapterId(item)))) reading.setDay(plan.id, day, true)
        }}
      />
    }
    if (section === 'custom') {
      const done = () => (custom ? toPlan('custom') : go('plans'))
      const editing = first === 'new' ? null : custom
      return <CustomPlanEditor key={editing?.id ?? 'new'} plan={editing} read={chaptersRead} today={today} onBack={done} onSave={outline => {
        reading.saveCustom(outline, !editing)
        toPlan('custom')
      }} />
    }
    if (yearView) {
      return <YearPlan
        view={yearView === 'today' && !settings ? 'plan' : yearView}
        detail={second}
        streak={streak}
        started={Boolean(settings)}
        settings={settings ?? { start: today, translation: 'KJV' }}
        today={today}
        reading={reading}
        signedIn={member || waiting}
        onNavigate={go}
        onAccount={() => setPanel({ name: 'account' })}
        onStart={startYear}
        onRestart={fresh => {
          reading.restartYear(fresh)
          go('year/today')
        }}
      />
    }
    return null
  }

  async function continueAsGuest() {
    const { error } = await supabase.auth.signInAnonymously().catch(error => ({ error }))
    // If guest accounts are switched off or unreachable, still let the person read in this browser.
    if (error) {
      console.warn('Guest account not created:', error.message)
      setOfflineGuest(browserGuest(true))
    }
  }

  async function signOut() {
    await reading.signOut()
    setLeft(true)
    setOfflineGuest(browserGuest(false))
    window.location.hash = ''
  }

  // Someone with an account can keep reading here while it can't be reached.
  const waiting = !session && !left && Boolean(reading.state.owner) && (authReady ? !online : slow)
  const signedOut = !session && !offlineGuest && !waiting
  const content = signedOut ? (authReady ? <SignIn onGuest={continueAsGuest} /> : <div className="sign-in-wait" role="status"><Logo size={56} />{slow ? 'Still connecting. Check your connection.' : 'Opening Daily Grace…'}</div>) : page()
  const atHome = content === null
  const closePanel = () => setPanel(current => (current?.name === 'streak' ? current.back : null))
  const message = <Finished books={finished} onClose={clearFinished} />

  // The home page is not on screen when the address changes, so scroll once it is.
  useEffect(() => {
    if (section === 'bible' || hash.startsWith('year/progress/')) return
    if (!atHome) window.scrollTo(0, 0)
    else if (hash === 'plans') document.getElementById('plans')?.scrollIntoView()
  }, [atHome, hash, section])

  return (
    <>
      {!panel && message}
      {content ?? <>
      <header className="site-header">
        <div className="shell header-inner">
          <a href="#today" className="wordmark" onClick={() => setActiveNav('today')}>
            <Logo />
            <span>Daily Grace<small>WALK IN THE WORD</small></span>
          </a>
          <nav className="site-nav" aria-label="Main navigation">
            <a href="#today" className={activeNav === 'today' ? 'active' : ''} onClick={() => setActiveNav('today')}><Icon name="sun" size={17} /> Today</a>
            <a href="#plans" className={activeNav === 'plans' ? 'active' : ''} onClick={() => setActiveNav('plans')}><Icon name="book" size={17} /> Plans</a>
            <a href="#bible"><Icon name="cross" size={17} /> Bible</a>
            <button type="button" onClick={() => setPanel({ name: 'progress' })}><Icon name="progress" size={17} /> Progress</button>
            <button type="button" disabled={!authReady} onClick={() => setPanel({ name: 'account' })}>{member || waiting ? 'Account' : 'Save progress'}</button>
          </nav>
          <StreakBadge streak={streak} />
        </div>
      </header>

      <main id="today" className="shell">
        <div className="intro">
          <div>
            <div className="eyebrow intro-label"><span /> A DAILY WALK WITH GOD</div>
            <h1>Welcome to Daily Grace</h1>
            <p>Make space for Scripture, one day at a time.</p>
          </div>
          <div className="date"><Icon name="calendar" size={17} />{dateLabel}</div>
        </div>

        <section className="hero" aria-labelledby="verse-title">
          <div className="hero-inner">
            <div className="hero-label eyebrow"><Icon name="sun" size={17} /><h2 id="verse-title">TODAY’S DEVOTIONAL</h2></div>
            {devotional ? <>
              <blockquote style={devotional.verse.length > 150 ? { fontSize: 'clamp(21px, 2.5vw, 30px)', lineHeight: 1.32 } : undefined}>“{devotional.verse}”</blockquote>
              <div className="verse-source"><span />{devotional.reference} <span className="translation">KJV</span></div>
              <button type="button" className="primary" onClick={() => setPanel({ name: 'devotional' })}>Read devotional <Icon name="arrow" size={17} /></button>
            </> : devotionalFailed ? <>
              <p style={{ margin: '16px 0 0' }}>Today’s devotional didn’t load. Check your connection and try again.</p>
              <button type="button" className="primary" onClick={retryDevotional}>Try again</button>
            </> : <p style={{ margin: '16px 0' }} role="status">Loading today’s devotional…</p>}
          </div>
        </section>

        <section className="reading" id="plans" aria-labelledby="plans-title">
          <div className="section-intro">
            <div>
              <div className="eyebrow intro-label"><span /> GROW IN THE WORD</div>
              <h2 id="plans-title">Bible Reading Plans</h2>
              <p>Choose a plan that fits your season and build a daily rhythm in Scripture.</p>
            </div>
          </div>
          <div className="plan-grid">
            {allPlans.map(plan => (
              <article className={`plan-card ${plan.id}`} key={plan.id}>
                <div className="plan-art" aria-hidden="true">
                  <span className="art-orbit" />
                  <span className="art-orbit secondary-orbit" />
                  <span className="ghost-icon"><Icon name={plan.icon} size={112} /></span>
                  <span className="plan-symbol"><Icon name={plan.icon} size={24} /></span>
                </div>
                <div className="plan-body">
                  <div className="plan-meta"><span className="eyebrow">{plan.tag}</span><span><Icon name="clock" size={15} /> {plan.days} {plan.days === 1 ? 'day' : 'days'}</span></div>
                  <h3>{plan.title}</h3>
                  <p>{plan.description}</p>
                  <button type="button" onClick={() => openPlan(plan.id)}>{completed[plan.id].length === plan.days ? 'View plan' : completed[plan.id].length || (plan.id === 'bible' && settings) ? 'Continue plan' : plan.id === 'bible' ? 'Start plan' : plan.id === 'custom' ? 'Open plan' : 'Explore plan'} <Icon name="arrow" size={17} /></button>
                </div>
              </article>
            ))}
            {!ownPlan && (
              <article className="plan-card custom">
                <div className="plan-art" aria-hidden="true">
                  <span className="art-orbit" />
                  <span className="art-orbit secondary-orbit" />
                  <span className="ghost-icon"><Icon name="pencil" size={112} /></span>
                  <span className="plan-symbol"><Icon name="pencil" size={24} /></span>
                </div>
                <div className="plan-body">
                  <div className="plan-meta"><span className="eyebrow">YOUR OWN PLAN</span><span><Icon name="clock" size={15} /> Your pace</span></div>
                  <h3>Make your own plan</h3>
                  <p>Choose the books and chapters you want to read, and how many to read each day.</p>
                  <button type="button" onClick={() => go('custom')}>Choose chapters <Icon name="arrow" size={17} /></button>
                </div>
              </article>
            )}
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="shell footer-inner"><span><Logo size={22} /> Daily Grace</span><p>Daily devotional Scripture from the King James Version.</p></div>
      </footer>
      </>}

      <dialog ref={dialog} onCancel={event => { event.preventDefault(); closePanel() }} onClick={event => { if (event.target === event.currentTarget) closePanel() }} aria-labelledby="panel-title">
        {panel && message}
        <div className="panel">
          <button type="button" className="panel-close" aria-label="Close" onClick={closePanel}><Icon name="close" /></button>
          {panel?.name === 'streak' && <StreakReached streak={streak} today={today} onClose={closePanel} />}
          {panel?.name === 'account' && waiting && <>
            <div className="eyebrow intro-label">DAILY GRACE ACCOUNT</div>
            <h2 id="panel-title">You’re offline</h2>
            <p>Keep reading. Your progress is safe in this browser, and it will be saved to your account when you’re connected again.</p>
          </>}
          {panel?.name === 'account' && !waiting && <Account session={session} status={reading.status} chaptersRead={chaptersRead.size} onSignOut={signOut} onDone={() => setPanel(null)} />}
          {panel?.name === 'devotional' && devotional && <>
            <div className="eyebrow intro-label"><Icon name="sun" size={17} /> TODAY’S DEVOTIONAL</div>
            <h2 id="panel-title">{devotional.reference}</h2>
            <h3>Bible verse</h3>
            <blockquote style={{ marginTop: 0 }}>“{devotional.verse}”</blockquote>
            <button type="button" className="account-switch" onClick={() => {
              setPanel(null)
              go(`bible/${bookCodes[devotional.book]}/${devotional.chapter}`)
            }}>Read {devotional.book} {devotional.chapter}</button>
            <h3>Devotional</h3><p><strong>{devotional.title}.</strong> {devotional.devotional}</p>
            <h3>Prayer</h3><p>{devotional.prayer}</p>
            {reading.state.devotionals.includes(today)
              ? <div className="completed" role="status"><Icon name="check" /> Completed</div>
              : <button type="button" className="primary panel-action" onClick={() => reading.setDevotional(today, true)}><Icon name="check" size={17} /> Mark as read</button>}
          </>}
          {panel?.name === 'progress' && <>
            <div className="eyebrow intro-label"><Icon name="progress" size={17} /> READING PLANS</div>
            <h2 id="panel-title">My Progress</h2>
            <p>See how far you’ve come in each plan. {member ? 'Your progress is saved to your account.' : 'You’re reading as a guest. Add your email to keep your progress on every device.'}</p>
            <div className="progress-list">
              <button type="button" onClick={() => {
                setPanel(null)
                go('year/progress')
              }}>
                <span><strong>Your Bible Shelf</strong><small>{chaptersRead.size.toLocaleString('en-US')} of 1,189 chapters read</small></span><Icon name="chevron" size={17} />
              </button>
              {allPlans.map(plan => (
                <button key={plan.id} type="button" onClick={() => openPlan(plan.id)}>
                  <span><strong>{plan.title}</strong><small>{completed[plan.id].length} of {plan.days} {plan.days === 1 ? 'day' : 'days'} complete</small></span><Icon name="chevron" size={17} />
                </button>
              ))}
            </div>
          </>}
          {selectedPlan && <>
            <div className="eyebrow intro-label"><Icon name={selectedPlan.icon} size={17} /> {selectedPlan.tag}</div>
            <h2 id="panel-title">{selectedPlan.title}</h2>
            <p>{selectedPlan.description}</p>
            <div className="plan-progress">
              <div><span>Plan progress</span><span>{done} / {selectedPlan.days} {selectedPlan.days === 1 ? 'day' : 'days'}</span></div>
              <progress value={done} max={selectedPlan.days} aria-label={`${selectedPlan.title} progress`} />
            </div>
            {nextDay ? <>
              <h3>Day {nextDay} · Reading</h3>
              <p>{describe(selectedPlan.chapters(nextDay)).join(', ')}, King James Version</p>
              <button type="button" className="account-switch" onClick={() => {
                setPanel(null)
                go(`read/${selectedPlan.id}/${nextDay}/0`)
              }}>Read it here</button>
              <br />
              <button className="primary panel-action" type="button" onClick={() => tickDay(selectedPlan, nextDay, true)}><Icon name="check" size={17} /> Mark day complete</button>
            </> : <div className="completed"><Icon name="check" /> Plan complete. Well done!</div>}
            {!nextDay && selectedPlan.id !== 'bible' && <button type="button" className="primary panel-action" onClick={() => reading.restartPlan(selectedPlan.id as Exclude<PlanChoice, 'bible'>)}>Start this plan again</button>}
            {done > 0 && <button type="button" className="account-switch" onClick={() => tickDay(selectedPlan, selectedDays[done - 1], false)}>Undo day {selectedDays[done - 1]}</button>}
            {selectedPlan.id === 'custom' && <>
              <hr style={{ margin: '18px 0 4px', borderColor: '#e8e3d9' }} />
              {deleting ? <>
                <p>Delete “{selectedPlan.title}”? The chapters you’ve read stay on your Bible Shelf.</p>
                <div className="plan-links">
                  <button type="button" className="account-switch" onClick={() => {
                    setPanel(null)
                    reading.saveCustom(null)
                  }}>Delete it</button>
                  <button type="button" className="account-switch" onClick={() => setDeleting(false)}>Keep it</button>
                </div>
              </> : <div className="plan-links">
                <button type="button" className="account-switch" onClick={() => {
                  setPanel(null)
                  go(nextDay ? 'custom' : 'custom/new')
                }}>{nextDay ? 'Edit plan' : 'Make a new plan'}</button>
                <button type="button" className="account-switch" onClick={() => setDeleting(true)}>Delete plan</button>
              </div>}
            </>}
          </>}
        </div>
      </dialog>
    </>
  )
}
