import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { bookCodes, canReadHere, getChapter, type Verse } from './bible-api'
import Logo from './logo'
import type { Reading } from './progress'
import { library, newTestament, oldTestament, translations, type Translation } from './scripture'
import { StreakBadge, type Streak } from './streak'
import { Tick } from './year-plan'
import './year-plan.css'
import './bible.css'

const books = [...oldTestament, ...newTestament]
const readable = translations.filter(([code]) => canReadHere(code))
const PLACE = 'dailyGrace.bible'

type Place = { index: number; translation: Translation }

function savedPlace(): Partial<Place> {
  try {
    return JSON.parse(localStorage.getItem(PLACE) ?? 'null') ?? {}
  } catch {
    return {}
  }
}

const address = (index: number) => `bible/${bookCodes[library[index].book]}/${library[index].chapter}`

/** Finds the chapter an address such as "bible/JHN/3" points to. */
function indexFrom(code?: string, chapter?: string) {
  const book = books.find(([name]) => bookCodes[name] === code?.toUpperCase())
  if (!book) return null
  const number = Math.min(Math.max(Number(chapter) || 1, 1), book[1])
  return library.findIndex(item => item.book === book[0] && item.chapter === number)
}

type Marks = Pick<Reading, 'chapters' | 'setChapters'>

export default function Bible({ code, chapter, preferred, reading, streak, onNavigate }: {
  code?: string
  chapter?: string
  preferred: Translation
  reading: Marks
  streak: Streak
  onNavigate: (hash: string) => void
}) {
  const [saved] = useState(savedPlace)
  const [translation, setTranslation] = useState<Translation>(() =>
    [saved.translation, preferred, readable[0][0]].find((value): value is Translation => Boolean(value && canReadHere(value)))!)
  const [choosing, setChoosing] = useState(false)
  const remembered = Number.isInteger(saved.index) && library[saved.index!] ? saved.index! : 0
  const current = indexFrom(code, chapter) ?? remembered
  const here = library[current]
  const previous = library[current - 1]
  const next = library[current + 1]
  const heading = useRef<HTMLHeadingElement>(null)
  const fromEnd = useRef(false)
  const close = useCallback(() => setChoosing(false), [])

  // Each chapter starts at its beginning.
  useEffect(() => {
    window.scrollTo(0, 0)
    if (fromEnd.current) heading.current?.focus({ preventScroll: true })
    fromEnd.current = false
  }, [current])

  useEffect(() => {
    try {
      localStorage.setItem(PLACE, JSON.stringify({ index: current, translation }))
    } catch {
      // Reading still works when the browser restricts storage.
    }
  }, [current, translation])

  function open(index: number, atEnd = false) {
    setChoosing(false)
    fromEnd.current = atEnd
    onNavigate(address(index))
  }

  return (
    <div className="yr bible-page">
      <header className="yr-top">
        <div className="yr-shell">
          <a className="yr-brand" href="#today"><Logo size={34} /> Daily Grace</a>
          <nav aria-label="Main navigation">
            <a href="#today">Home</a>
            <a href="#year/today">My plan</a>
            <a href="#year/progress">Progress</a>
            <a href={`#${address(current)}`} aria-current="page">Bible</a>
          </nav>
          <StreakBadge streak={streak} />
        </div>
      </header>
      <div className="bible-bar">
        <div className="yr-shell">
          <button type="button" className="bible-step" disabled={!previous} aria-label="Previous chapter" onClick={() => open(current - 1)}>‹</button>
          <button type="button" className="bible-place" aria-expanded={choosing} aria-controls="bible-chooser" onClick={() => setChoosing(!choosing)}>
            <span aria-live="polite">{here.book} {here.chapter}</span><i aria-hidden="true">{choosing ? '▴' : '▾'}</i>
          </button>
          <button type="button" className="bible-step" disabled={!next} aria-label="Next chapter" onClick={() => open(current + 1)}>›</button>
          <select aria-label="Translation" value={translation} onChange={event => {
            const match = readable.find(([code]) => code === event.currentTarget.value)
            if (match) setTranslation(match[0])
          }}>{readable.map(([code, name]) => <option key={code} value={code}>{code}, {name}</option>)}</select>
        </div>
        {choosing && <Chooser current={current} read={reading.chapters} onOpen={open} onClose={close} />}
      </div>
      <main className="bible-text">
        <h1 ref={heading} tabIndex={-1}>{here.book} {here.chapter}</h1>
        <ChapterText key={`${current}/${translation}`} index={current} translation={translation} read={reading.chapters.has(current + 1)} onRead={reading.setChapters} />
        <nav className="bible-turn" aria-label="Chapters">
          {previous ? <button type="button" onClick={() => open(current - 1, true)}><small>Previous</small><strong>{previous.book} {previous.chapter}</strong></button> : <span />}
          {next && <button type="button" className="next" onClick={() => open(current + 1, true)}><small>Next</small><strong>{next.book} {next.chapter}</strong></button>}
        </nav>
      </main>
    </div>
  )
}

function ChapterText({ index, translation, read, onRead }: {
  index: number
  translation: Translation
  read: boolean
  onRead: Reading['setChapters']
}) {
  const { book, chapter } = library[index]
  const [verses, setVerses] = useState<Verse[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    getChapter(book, chapter, translation).then(result => {
      if (!current) return
      setVerses(result)
      // Fetch the next chapter quietly, so turning the page feels instant.
      const next = library[index + 1]
      if (next) getChapter(next.book, next.chapter, translation).catch(() => {})
    }, () => { if (current) setFailed(true) })
    return () => { current = false }
  }, [book, chapter, translation, attempt, index])

  return (
    <section aria-label={`${book} ${chapter}`} aria-busy={!verses && !failed}>
      {!verses && !failed && <p className="yr-muted" role="status">Loading {book} {chapter}…</p>}
      {failed && <div role="alert">
        <p>This chapter didn’t load. Check your connection and try again.</p>
        <button type="button" className="yr-button" onClick={() => { setFailed(false); setAttempt(attempt + 1) }}>Try again</button>
      </div>}
      {verses?.map(verse => <p className="yr-verse" key={verse.number}><sup>{verse.number}</sup>{verse.text}</p>)}
      {verses && <button type="button" className={read ? 'bible-mark read' : 'bible-mark'} aria-pressed={read} aria-label={`${book} ${chapter} read`} onClick={() => onRead([index + 1], !read)}>
        {read ? <><Tick /> Read</> : 'Mark as read'}
      </button>}
    </section>
  )
}

function Chooser({ current, read, onOpen, onClose }: { current: number; read: Set<number>; onOpen: (index: number) => void; onClose: () => void }) {
  const [book, setBook] = useState(library[current].book)
  const [search, setSearch] = useState('')
  const panel = useRef<HTMLDivElement>(null)
  const chapters = useRef<HTMLDivElement>(null)
  const count = books.find(([name]) => name === book)![1]
  const first = useMemo(() => library.findIndex(item => item.book === book), [book])
  const matches = (name: string) => name.toLowerCase().includes(search.trim().toLowerCase())
  const shelves = [{ name: 'Old Testament', books: oldTestament }, { name: 'New Testament', books: newTestament }]
    .map(shelf => ({ ...shelf, books: shelf.books.filter(([name]) => matches(name)) }))

  useEffect(() => {
    panel.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [onClose])

  const whole = (name: string, length: number) => {
    const from = library.findIndex(item => item.book === name)
    return Array.from({ length }, (_, i) => from + i + 1).every(id => read.has(id))
  }

  return (
    <div className="bible-chooser" id="bible-chooser" ref={panel}>
      <div className="yr-shell">
        <div className="bible-books">
          <input type="search" aria-label="Find a book" placeholder="Find a book" value={search} onChange={event => setSearch(event.currentTarget.value)} />
          {shelves.map(shelf => shelf.books.length > 0 && <div key={shelf.name}>
            <h2 className="yr-small">{shelf.name}</h2>
            <div>{shelf.books.map(([name, length]) => <button key={name} type="button" aria-pressed={name === book} onClick={() => {
              setBook(name)
              chapters.current?.scrollIntoView({ block: 'nearest' })
            }}>{name}{whole(name, length) && <><Tick size={14} /><span className="yr-hidden">, finished</span></>}</button>)}</div>
          </div>)}
          {!shelves.some(shelf => shelf.books.length) && <p className="yr-muted">No book matches “{search}”.</p>}
        </div>
        <div className="bible-chapters" ref={chapters}>
          <h2>{book}</h2>
          <div>{Array.from({ length: count }, (_, i) => <button key={i} type="button" className={read.has(first + i + 1) ? 'read' : undefined} aria-label={`${book} ${i + 1}${read.has(first + i + 1) ? ', read' : ''}`} aria-current={first + i === current ? 'page' : undefined} onClick={() => onOpen(first + i)}>{i + 1}</button>)}</div>
        </div>
      </div>
    </div>
  )
}
