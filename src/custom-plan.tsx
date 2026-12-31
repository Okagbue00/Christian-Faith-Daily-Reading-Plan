import { useMemo, useState } from 'react'
import { chapterId, formatDate, library, newTestament, oldTestament, planDate } from './scripture'
import type { CustomPlan } from './progress'
import { Tick } from './year-plan'
import './custom-plan.css'

const MOST_A_DAY = 10
let first = 1
const shelves = ([['Old Testament', oldTestament], ['New Testament', newTestament]] as const).map(([name, list]) => ({
  name,
  books: list.map(([book, count]) => {
    const ids = Array.from({ length: count }, (_, i) => first + i)
    first += count
    return { book, ids }
  }),
}))
const every = shelves.flatMap(shelf => shelf.books)
const from = (names: string[]) => every.filter(item => names.includes(item.book)).flatMap(item => item.ids)
const picks: [string, number[]][] = [
  ['The Gospels', from(['Matthew', 'Mark', 'Luke', 'John'])],
  ['Wisdom books', from(['Job', 'Psalms', 'Proverbs', 'Ecclesiastes', 'Song of Solomon'])],
  ['Paul’s letters', every.slice(44, 57).flatMap(item => item.ids)],
]

/** Where someone chooses the chapters of their own plan, and how many to read a day. */
export default function CustomPlanEditor({ plan, read, today, onSave, onBack }: {
  plan: CustomPlan | null
  read: Set<number>
  today: string
  onSave: (plan: Pick<CustomPlan, 'name' | 'perDay' | 'chapters'>) => void
  onBack: () => void
}) {
  const [name, setName] = useState(plan?.name ?? '')
  const [perDay, setPerDay] = useState(plan?.perDay ?? 2)
  const [chosen, setChosen] = useState(() => new Set(plan?.chapters))
  const [open, setOpen] = useState<string | null>(null)
  const unread = useMemo(() => library.map(chapterId).filter(id => !read.has(id)), [read])

  const set = (ids: number[], on: boolean) => setChosen(current => {
    const next = new Set(current)
    for (const id of ids) {
      if (on) next.add(id)
      else next.delete(id)
    }
    return next
  })

  const count = chosen.size
  const finished = plan ? plan.done.filter(id => chosen.has(id)).length : 0
  const days = Math.ceil(count / perDay)
  const left = Math.ceil((count - finished) / perDay)
  const plural = (value: number, word: string) => `${value.toLocaleString('en-US')} ${word}${value === 1 ? '' : 's'}`

  return (
    <div className="yr custom-page">
      <header className="yr-top"><div className="yr-shell"><button type="button" className="yr-link yr-back" onClick={onBack}>‹ Back</button></div></header>
      <form onSubmit={event => {
        event.preventDefault()
        if (count) onSave({ name: name.trim() || 'My reading plan', perDay, chapters: [...chosen] })
      }}>
        <main className="yr-shell">
          <h1>{plan ? 'Edit your plan' : 'Make your own plan'}</h1>
          <p className="yr-muted">Choose the books or chapters you want to read, and how many to read each day.</p>
          <div className="custom-basics">
            <label>Plan name<input type="text" maxLength={40} placeholder="My reading plan" value={name} onChange={event => setName(event.currentTarget.value)} /></label>
            <div role="group" aria-labelledby="custom-pace">
              <span id="custom-pace">Chapters a day</span>
              <div className="custom-step">
                <button type="button" aria-label="Fewer chapters a day" disabled={perDay <= 1} onClick={() => setPerDay(perDay - 1)}>−</button>
                <output aria-live="polite">{perDay}</output>
                <button type="button" aria-label="More chapters a day" disabled={perDay >= MOST_A_DAY} onClick={() => setPerDay(perDay + 1)}>+</button>
              </div>
            </div>
          </div>
          <div className="custom-picks">
            <span>Quick add</span>
            {picks.map(([label, ids]) => <button key={label} type="button" onClick={() => set(ids, true)}>{label}</button>)}
            {read.size > 0 && unread.length > 0 && <button type="button" onClick={() => set(unread, true)}>Everything I haven’t read</button>}
            {count > 0 && <button type="button" className="custom-clear" onClick={() => setChosen(new Set())}>Clear all</button>}
          </div>
          {shelves.map(shelf => (
            <section key={shelf.name}>
              <h2>{shelf.name}</h2>
              <ul>
                {shelf.books.map(({ book, ids }) => {
                  const some = ids.filter(id => chosen.has(id)).length
                  const all = some === ids.length
                  return (
                    <li key={book} className={open === book ? 'open' : ''}>
                      <div className="custom-book">
                        <label className="yr-check">
                          <input type="checkbox" checked={all} ref={input => { if (input) input.indeterminate = some > 0 && !all }} aria-label={`All of ${book}`} onChange={() => set(ids, !all)} />
                          <span className={some && !all ? 'some' : ''} aria-hidden="true"><Tick /></span>
                        </label>
                        <button type="button" aria-expanded={open === book} onClick={() => setOpen(open === book ? null : book)}>
                          <strong>{book}</strong>
                          <small>{some && !all ? `${some} of ${plural(ids.length, 'chapter')}` : plural(ids.length, 'chapter')}</small>
                          <i aria-hidden="true">{open === book ? '▴' : '▾'}</i>
                        </button>
                      </div>
                      {open === book && <div className="custom-chapters">
                        {ids.map((id, i) => <button key={id} type="button" aria-pressed={chosen.has(id)} aria-label={`${book} ${i + 1}`} onClick={() => set([id], !chosen.has(id))}>{i + 1}</button>)}
                      </div>}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </main>
        <div className="custom-bar">
          <div className="yr-shell">
            <p aria-live="polite">{count
              ? <><strong>{plural(count, 'chapter')}, {plural(days, 'day')}</strong><small>{left ? `Read every day to finish by ${formatDate(planDate(today, left), { month: 'long', day: 'numeric', year: 'numeric' })}` : 'You’ve read all of these in this plan'}</small></>
              : <strong>Choose at least one chapter</strong>}</p>
            <button type="submit" className="yr-button" disabled={!count}>{plan ? 'Save changes' : 'Start this plan'}</button>
          </div>
        </div>
      </form>
    </div>
  )
}
