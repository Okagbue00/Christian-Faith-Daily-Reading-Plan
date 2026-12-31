import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './account'
import {
  chapterId, chaptersFor, library, localDate, newTestament, oldTestament, planDate, plans, translations, yearSchedule, type PlanId, type ReadingSettings,
} from './scripture'

/** The ready-made plans that are ticked a day at a time. Bible in a Year follows from the chapters. */
type DayPlan = Exclude<PlanId, 'bible'>
const dayPlans: DayPlan[] = ['old', 'testament', 'psalms', 'proverbs']

/** A plan someone put together themselves. */
export type CustomPlan = {
  /** When it was made, which tells one plan from the next. */
  id: number
  name: string
  perDay: number
  chapters: number[]
  /** Chapters read as part of this plan. They count as read everywhere. */
  done: number[]
}

/** What is kept for a reader. Chapters are numbered 1 (Genesis 1) to 1,189 (Revelation 22). */
type Saved = {
  settings: ReadingSettings | null
  /** Chapters marked as read one by one, or by finishing a day of Bible in a Year. */
  chapters: number[]
  /** Finished days of the other plans. Their chapters count as read too. */
  days: Record<DayPlan, number[]>
  custom: CustomPlan | null
  /** Dates whose devotional is ticked. */
  devotionals: string[]
  /** Dates on which something was read, for the streaks. */
  active: string[]
}

export type ReadingState = Saved & {
  /** What was marked today, so undoing all of it also undoes today's place in the streak. */
  marked: { date: string; keys: string[] }
  /** The account this progress belongs to, or null while reading as a guest. */
  owner: string | null
  /** True when that account is a guest account, whose progress may move to a real one. */
  guest: boolean
  /** What the account held when this browser last reached it. */
  base: Remote | null
}

/** Dates packed small: the first one counted from 1970, then one bit for each day after it. */
type PackedDates = [number, string]

type Remote = {
  v: 2
  settings: ReadingSettings | null
  chapters: string
  old: string
  testament: string
  psalms: string
  proverbs: string
  custom: { id: number; name: string; perDay: number; chapters: string; done: string } | null
  devotionals: PackedDates
  active: PackedDates
}

export type SyncStatus = 'guest' | 'saving' | 'saved' | 'error'
export type FinishedBooks = { names: string[]; left: number }

const KEY = 'dailyGrace.reading'
/** The last date the streak message was shown, so it appears once a day. */
const SHOWN = 'dailyGrace.streakShown'
const TOTAL = library.length
const DAY_MS = 86_400_000
const books = [...oldTestament, ...newTestament]

const nothing = (): Saved => ({ settings: null, chapters: [], days: { old: [], testament: [], psalms: [], proverbs: [] }, custom: null, devotionals: [], active: [] })
const empty = (): ReadingState => ({ ...nothing(), marked: { date: '', keys: [] }, owner: null, guest: false, base: null })

const planLength = (id: PlanId) => plans.find(plan => plan.id === id)!.days
const planChapters = Object.fromEntries(dayPlans.map(id => {
  const plan = plans.find(plan => plan.id === id)!
  return [id, Array.from({ length: plan.days }, (_, i) => chaptersFor(plan, i + 1).map(chapterId))]
})) as Record<DayPlan, number[][]>

const tidy = (values: unknown, max: number) =>
  [...new Set(Array.isArray(values) ? values as number[] : [])].filter(value => Number.isInteger(value) && value >= 1 && value <= max).sort((a, b) => a - b)

const tidyDates = (values: unknown) =>
  [...new Set(Array.isArray(values) ? values as string[] : [])].filter(value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))).sort()

/** Packs a list of days into a short hex string: one bit for each day. */
export function packDays(days: number[], max: number) {
  const digits = Array<number>(Math.ceil(max / 4)).fill(0)
  for (const day of days) digits[(day - 1) >> 2] |= 1 << ((day - 1) & 3)
  return digits.map(digit => digit.toString(16)).join('')
}

export function unpackDays(packed: unknown, max: number) {
  if (typeof packed !== 'string') return []
  const days: number[] = []
  for (let day = 1; day <= max; day++) {
    if ((parseInt(packed[(day - 1) >> 2] ?? '0', 16) || 0) & (1 << ((day - 1) & 3))) days.push(day)
  }
  return days
}

const eachPlan = (value: (id: DayPlan) => number[]) => Object.fromEntries(dayPlans.map(id => [id, value(id)])) as Record<DayPlan, number[]>

/** A copy of the plan with new progress, keeping only chapters that belong to it. */
function withDone(plan: CustomPlan | null, done: (plan: CustomPlan) => number[]): CustomPlan | null {
  if (!plan) return null
  const inside = new Set(plan.chapters)
  return { ...plan, done: tidy(done(plan).filter(chapter => inside.has(chapter)), TOTAL) }
}

function cleanCustom(value: unknown): CustomPlan | null {
  const plan = value as Partial<CustomPlan> | null | undefined
  const chapters = tidy(plan?.chapters, TOTAL)
  if (!plan || !chapters.length) return null
  const perDay = Math.min(Math.max(Math.round(Number(plan.perDay)) || 1, 1), 10)
  return withDone({ id: Number(plan.id) || 1, name: String(plan.name ?? '').slice(0, 40) || 'My reading plan', perDay, chapters, done: [] }, () => tidy(plan.done, TOTAL))
}

/** The chapters of one day of someone's own plan. */
export const customDay = (plan: CustomPlan, day: number) => plan.chapters.slice((day - 1) * plan.perDay, day * plan.perDay)
export const customDays = (plan: CustomPlan) => Math.ceil(plan.chapters.length / plan.perDay)

const toNumber = (date: string) => Math.round(Date.parse(date) / DAY_MS)
const toDate = (number: number) => new Date(number * DAY_MS).toISOString().slice(0, 10)

/** Keeps the most recent dates, so the saved record can never grow without end. */
function packDates(dates: string[], keep: number): PackedDates {
  if (!dates.length) return [0, '']
  const numbers = dates.map(toNumber)
  const last = Math.max(...numbers)
  const recent = numbers.filter(number => number > last - keep)
  const first = Math.min(...recent)
  return [first, packDays(recent.map(number => number - first + 1), last - first + 1)]
}

function unpackDates(packed: unknown): string[] {
  if (!Array.isArray(packed) || !Number.isInteger(packed[0]) || typeof packed[1] !== 'string') return []
  return unpackDays(packed[1], Math.min(packed[1].length * 4, 4000)).map(day => toDate(packed[0] + day - 1))
}

function cleanSettings(value: unknown): ReadingSettings | null {
  const settings = value as Partial<ReadingSettings> | null
  if (!settings || !/^\d{4}-\d{2}-\d{2}$/.test(settings.start ?? '')) return null
  const match = translations.find(([code]) => code === settings.translation)
  return { start: settings.start!, translation: match?.[0] ?? 'KJV' }
}

/** Brings over progress from when whole days were saved instead of chapters. */
function fromDays(settings: ReadingSettings | null, completed: Record<PlanId, number[]>, ticks: Record<string, string[]> = {}): Saved {
  const today = localDate(new Date())
  const schedule = yearSchedule(settings?.start ?? today)
  const chapters = new Set<number>()
  const devotionals: string[] = []
  const active: string[] = []
  const add = (day: number, parts: string[]) => {
    const { old, new: fresh } = schedule[day - 1]
    if (parts.includes('old')) for (const chapter of old) chapters.add(chapterId(chapter))
    if (parts.includes('new')) for (const chapter of fresh) chapters.add(chapterId(chapter))
    if (!settings) return
    const date = planDate(settings.start, day)
    if (parts.includes('devotional')) devotionals.push(date)
    if (date <= today) active.push(date)
  }
  for (const day of tidy(completed.bible, 365)) add(day, ['old', 'new', 'devotional'])
  for (const [day, parts] of Object.entries(ticks)) if (tidy([Number(day)], 365).length && Array.isArray(parts)) add(Number(day), parts)
  return {
    settings, chapters: tidy([...chapters], TOTAL), devotionals: tidyDates(devotionals), active: tidyDates(active),
    days: eachPlan(id => tidy(completed[id], planLength(id))), custom: null,
  }
}

function read(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

function loadState(): ReadingState {
  const saved = read(KEY)
  if (saved?.chapters) {
    return {
      settings: cleanSettings(saved.settings),
      chapters: tidy(saved.chapters, TOTAL),
      days: eachPlan(id => tidy(saved.days?.[id], planLength(id))),
      custom: cleanCustom(saved.custom),
      devotionals: tidyDates(saved.devotionals),
      active: tidyDates(saved.active),
      marked: saved.marked?.keys ? saved.marked : { date: '', keys: [] },
      owner: saved.owner ?? null,
      guest: Boolean(saved.guest),
      base: saved.base ?? null,
    }
  }
  if (saved) {
    const older = fromDays(cleanSettings(saved.settings), saved.completed ?? {}, saved.ticks ?? {})
    return { ...empty(), ...older, owner: saved.owner ?? null, guest: Boolean(saved.guest) }
  }
  const counts = read('dailyGrace.progress') ?? {}
  const first = (id: PlanId) => Array.from({ length: Math.min(Number(counts[id]) || 0, planLength(id)) }, (_, i) => i + 1)
  return { ...empty(), ...fromDays(cleanSettings(read('dailyGrace.yearSettings')), { bible: first('bible'), old: [], proverbs: [], testament: first('testament'), psalms: first('psalms') }) }
}

export function toRemote(state: Saved): Remote {
  return {
    v: 2,
    settings: state.settings,
    chapters: packDays(state.chapters, TOTAL),
    old: packDays(state.days.old, 300),
    testament: packDays(state.days.testament, 90),
    psalms: packDays(state.days.psalms, 30),
    proverbs: packDays(state.days.proverbs, 31),
    custom: state.custom && {
      id: state.custom.id, name: state.custom.name, perDay: state.custom.perDay,
      chapters: packDays(state.custom.chapters, Math.max(...state.custom.chapters)),
      done: packDays(state.custom.done, Math.max(0, ...state.custom.done)),
    },
    devotionals: packDates(state.devotionals, 400),
    active: packDates(state.active, 1500),
  }
}

function fromRemote(value: unknown): Saved {
  const remote = value as Partial<Remote> & { completed?: Record<PlanId, string> }
  const settings = cleanSettings(remote.settings)
  if (remote.v !== 2) {
    const days = (id: PlanId) => unpackDays(remote.completed?.[id], planLength(id))
    return fromDays(settings, { bible: days('bible'), old: [], proverbs: [], testament: days('testament'), psalms: days('psalms') })
  }
  return {
    settings,
    chapters: unpackDays(remote.chapters, TOTAL),
    days: eachPlan(id => unpackDays(remote[id], planLength(id))),
    custom: cleanCustom(remote.custom && { ...remote.custom, chapters: unpackDays(remote.custom.chapters, TOTAL), done: unpackDays(remote.custom.done, TOTAL) }),
    devotionals: unpackDates(remote.devotionals),
    active: unpackDates(remote.active),
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const unsaved = (state: ReadingState) => !same(toRemote(state), state.base)

/** Applies what changed in this browser since the last save to what the account holds now. */
function combine<T extends string | number>(before: T[], here: T[], account: T[]): T[] {
  const old = new Set(before)
  const mine = new Set(here)
  const removed = new Set(before.filter(value => !mine.has(value)))
  return [...new Set([...account.filter(value => !removed.has(value)), ...here.filter(value => !old.has(value))])]
}

/** Decides what to keep when the browser and the account both hold progress. */
export function reconcile(local: ReadingState, remote: unknown, userId: string, guest = false): ReadingState {
  const account = remote ? fromRemote(remote) : nothing()
  // Someone else used this browser: never mix their progress in.
  if (local.owner && local.owner !== userId && !local.guest) return { ...empty(), ...account, owner: userId, guest }
  if (!remote) return { ...local, owner: userId, guest, base: null }
  // Without a shared starting point, as when a guest signs in, keep everything from both places.
  const known = local.owner === userId && local.base ? local.base : null
  const before = known ? fromRemote(known) : nothing()
  // The plan made or edited here since the last save wins; otherwise the account's does.
  const outline = (plan: CustomPlan | null) => plan && [plan.id, plan.name, plan.perDay, plan.chapters]
  const planHere = known ? !same(outline(local.custom), outline(before.custom)) : !account.custom
  const custom = withDone(planHere ? local.custom : account.custom, plan => {
    const progress = (from: CustomPlan | null) => (from?.id === plan.id ? from.done : [])
    return local.custom?.id === account.custom?.id
      ? combine(progress(before.custom), progress(local.custom), progress(account.custom))
      : [...progress(local.custom), ...progress(account.custom)]
  })
  // Chapters read in a plan that is replaced stay read.
  const inside = new Set([...(custom?.chapters ?? []), ...(before.custom?.done ?? [])])
  const leftOver = [...(local.custom?.done ?? []), ...(account.custom?.done ?? [])].filter(chapter => !inside.has(chapter))
  const changedHere = known ? !same(local.settings, before.settings) : false
  return {
    ...local,
    settings: changedHere ? local.settings : account.settings ?? local.settings,
    chapters: tidy([...combine(before.chapters, local.chapters, account.chapters), ...leftOver], TOTAL),
    days: eachPlan(id => tidy(combine(before.days[id], local.days[id], account.days[id]), planLength(id))),
    custom,
    devotionals: tidyDates(combine(before.devotionals, local.devotionals, account.devotionals)),
    active: tidyDates(combine(before.active, local.active, account.active)),
    owner: userId,
    guest,
    base: known,
  }
}

/** Every chapter read, however it was marked. A chapter in two plans is still one chapter. */
export function chaptersRead(state: Saved) {
  const all = new Set(state.chapters)
  for (const id of dayPlans) for (const day of state.days[id]) for (const chapter of planChapters[id][day - 1]) all.add(chapter)
  for (const chapter of state.custom?.done ?? []) all.add(chapter)
  return all
}

/** Marks chapters read or unread. Unmarking one also reopens any plan day that included it. */
function withChapters(state: Saved, ids: number[], done: boolean): Pick<Saved, 'chapters' | 'days' | 'custom'> {
  if (done) return { chapters: tidy([...state.chapters, ...ids], TOTAL), days: state.days, custom: withDone(state.custom, plan => [...plan.done, ...ids]) }
  const gone = new Set(ids)
  const kept = [...state.chapters]
  const days = { ...state.days }
  for (const id of dayPlans) {
    days[id] = state.days[id].filter(day => {
      const chapters = planChapters[id][day - 1]
      if (!chapters.some(chapter => gone.has(chapter))) return true
      kept.push(...chapters)
      return false
    })
  }
  return { chapters: tidy(kept.filter(chapter => !gone.has(chapter)), TOTAL), days, custom: withDone(state.custom, plan => plan.done.filter(chapter => !gone.has(chapter))) }
}

function finishedBooks(read: Set<number>) {
  let id = 0
  return books.filter(([, count]) => {
    let whole = true
    for (let i = 0; i < count; i++) if (!read.has(++id)) whole = false
    return whole
  }).map(([name]) => name)
}

export function useReading(session: Session | null) {
  const [state, setState] = useState(loadState)
  const [status, setStatus] = useState<SyncStatus>('guest')
  const [finished, setFinished] = useState<FinishedBooks | null>(null)
  /** The date whose first reading has just been marked, until its message is closed. */
  const [reached, setReached] = useState<string | null>(null)
  const celebrated = useRef<string>(read(SHOWN) ?? '')
  const latest = useRef(state)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const userId = session?.user.id ?? null
  const guest = Boolean(session?.user.is_anonymous)

  const replace = useCallback((next: ReadingState) => {
    latest.current = next
    setState(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // Reading remains available when the browser restricts storage.
    }
  }, [])

  /** Brings the browser and the account together, one save at a time. */
  const sync = useCallback((id: string, isCurrent: () => boolean) => {
    const work = async () => {
      if (!isCurrent()) return false
      setStatus('saving')
      try {
        const { data, error } = await supabase.auth.getUser()
        if (error) throw error
        if (!isCurrent()) return false
        const remote = data.user.user_metadata?.dailyGrace ?? null
        const next = reconcile(latest.current, remote, id, guest)
        const packed = toRemote(next)
        if (!same(packed, toRemote(latest.current)) || latest.current.owner !== id || latest.current.guest !== guest) replace(next)
        if (!same(packed, remote)) {
          const { error } = await supabase.auth.updateUser({ data: { dailyGrace: packed } })
          if (error) throw error
        }
        if (latest.current.owner === id) replace({ ...latest.current, base: packed })
        if (isCurrent()) setStatus(unsaved(latest.current) ? 'saving' : 'saved')
        return true
      } catch {
        if (isCurrent()) setStatus('error')
        return false
      }
    }
    const result = queue.current.then(work)
    queue.current = result
    return result
  }, [replace, guest])

  // Load the account's progress after sign-in, and again when the tab is reopened.
  useEffect(() => {
    if (!userId) {
      setStatus('guest')
      return
    }
    let current = true
    const refresh = () => {
      if (document.visibilityState === 'visible') void sync(userId, () => current)
    }
    void sync(userId, () => current)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      current = false
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [userId, sync])

  // Save later changes to the account shortly after they are made.
  useEffect(() => {
    if (!userId || state.owner !== userId || !unsaved(state)) return
    setStatus('saving')
    const timer = window.setTimeout(() => void sync(userId, () => latest.current.owner === userId), 700)
    return () => window.clearTimeout(timer)
  }, [state, userId, sync])

  /** Makes a change, keeps today's place in the streak, and notices when a book is finished. */
  const mark = useCallback((edit: (state: ReadingState) => Partial<Saved>, keys: string[], done: boolean) => {
    const before = latest.current
    const today = localDate(new Date())
    const earlier = before.marked.date === today ? before.marked.keys : []
    const marked = done ? [...new Set([...earlier, ...keys])] : earlier.filter(key => !keys.includes(key))
    let active = before.active
    if (done && keys.length) active = tidyDates([...active, today])
    if (!done && earlier.length && !marked.length) active = active.filter(date => date !== today)
    const next = { ...before, ...edit(before), active, marked: { date: today, keys: marked } }
    replace(next)
    if (!done) {
      setFinished(null)
      return
    }
    if (!before.active.includes(today) && active.includes(today) && celebrated.current !== today) {
      celebrated.current = today
      try { localStorage.setItem(SHOWN, JSON.stringify(today)) } catch { /* It may show again after a refresh. */ }
      setReached(today)
    }
    const already = finishedBooks(chaptersRead(before))
    const now = finishedBooks(chaptersRead(next))
    const names = now.filter(name => !already.includes(name))
    if (names.length) setFinished({ names, left: books.length - now.length })
  }, [replace])

  const setChapters = useCallback((ids: number[], done: boolean) => {
    const read = chaptersRead(latest.current)
    const changed = ids.filter(id => read.has(id) !== done)
    if (changed.length) mark(state => withChapters(state, changed, done), changed.map(id => `chapter ${id}`), done)
  }, [mark])

  const setDevotional = useCallback((date: string, done: boolean) => mark(state => ({
    devotionals: tidyDates(done ? [...state.devotionals, date] : state.devotionals.filter(value => value !== date)),
  }), [`devotional ${date}`], done), [mark])

  /** Ticks a whole day: its chapters, and for Bible in a Year its devotional too. */
  const setDay = useCallback((plan: PlanId, day: number, done: boolean) => {
    if (plan !== 'bible') {
      return mark(state => {
        const others = state.days[plan].filter(value => value !== day)
        return { days: { ...state.days, [plan]: tidy(done ? [...others, day] : others, planLength(plan)) } }
      }, [`${plan} ${day}`], done)
    }
    const { settings } = latest.current
    if (!settings) return
    const parts = yearSchedule(settings.start)[day - 1]
    const date = planDate(settings.start, day)
    const read = chaptersRead(latest.current)
    const ids = [...parts.old, ...parts.new].map(chapterId).filter(id => read.has(id) !== done)
    mark(state => ({
      ...withChapters(state, ids, done),
      devotionals: tidyDates(done ? [...state.devotionals, date] : state.devotionals.filter(value => value !== date)),
    }), [...ids.map(id => `chapter ${id}`), `devotional ${date}`], done)
  }, [mark])

  /** Marks chapters inside someone's own plan, even ones already read elsewhere. */
  const setCustomChapters = useCallback((ids: number[], done: boolean) => mark(state => ({
    custom: withDone(state.custom, plan => (done ? [...plan.done, ...ids] : plan.done.filter(id => !ids.includes(id)))),
  }), ids.map(id => `own plan ${id}`), done), [mark])

  /** Saves a new plan, changes the current one, or removes it. Chapters already read stay read. */
  const saveCustom = useCallback((outline: Pick<CustomPlan, 'name' | 'perDay' | 'chapters'> | null, fresh = false) => {
    const { custom: old, ...rest } = latest.current
    const custom = outline && cleanCustom({ ...outline, id: old && !fresh ? old.id : Date.now(), done: old && !fresh ? old.done : [] })
    const kept = new Set(custom?.done)
    const left = (old?.done ?? []).filter(chapter => !kept.has(chapter))
    replace({ ...rest, custom, chapters: tidy([...rest.chapters, ...left], TOTAL) })
  }, [replace])

  /** Opens a finished plan again from day 1. Its chapters stay read. */
  const restartPlan = useCallback((id: DayPlan | 'custom') => {
    const state = latest.current
    const read = id === 'custom' ? state.custom?.done ?? [] : state.days[id].flatMap(day => planChapters[id][day - 1])
    replace({
      ...state,
      chapters: tidy([...state.chapters, ...read], TOTAL),
      days: id === 'custom' ? state.days : { ...state.days, [id]: [] },
      custom: id === 'custom' ? withDone(state.custom, () => []) : state.custom,
    })
  }, [replace])

  /** Begins Bible in a Year again today. With `fresh`, every chapter goes back to unread. */
  const restartYear = useCallback((fresh: boolean) => {
    const state = latest.current
    const settings = { start: localDate(new Date()), translation: state.settings?.translation ?? 'KJV' as const }
    replace(fresh ? { ...state, settings, chapters: [], days: eachPlan(() => []), custom: withDone(state.custom, () => []) } : { ...state, settings })
  }, [replace])

  const setSettings = useCallback((settings: ReadingSettings) => replace({ ...latest.current, settings }), [replace])
  const clearReached = useCallback(() => setReached(null), [])
  const clearFinished = useCallback(() => setFinished(null), [])

  /** Saves, signs out, and clears this browser so the next person starts fresh. */
  const signOut = useCallback(async () => {
    const { owner, guest } = latest.current
    let saved = true
    if (owner && !guest && unsaved(latest.current)) saved = await sync(owner, () => true)
    if (owner) {
      const { error } = await supabase.auth.signOut({ scope: 'local' })
      if (error) throw error
    }
    if (saved) replace(empty())
    celebrated.current = ''
    try { localStorage.removeItem(SHOWN) } catch { /* Nothing was stored. */ }
  }, [replace, sync])

  const chapters = useMemo(() => chaptersRead(state), [state])
  const completed = useMemo<Record<PlanId | 'custom', number[]>>(() => ({
    ...state.days,
    custom: state.custom ? Array.from({ length: customDays(state.custom) }, (_, i) => i + 1).filter(day => customDay(state.custom!, day).every(chapter => state.custom!.done.includes(chapter))) : [],
    // A day is complete once its chapters are read, wherever they were read.
    bible: state.settings
      ? yearSchedule(state.settings.start).flatMap((parts, i) => ([...parts.old, ...parts.new].every(chapter => chapters.has(chapterId(chapter))) ? [i + 1] : []))
      : [],
  }), [state.days, state.custom, state.settings, chapters])

  return { state, status, chapters, completed, finished, clearFinished, reached, clearReached, setDay, setChapters, setCustomChapters, saveCustom, restartPlan, restartYear, setDevotional, setSettings, signOut }
}

export type Reading = ReturnType<typeof useReading>
