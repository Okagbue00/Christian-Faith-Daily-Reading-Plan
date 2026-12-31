import { useCallback, useEffect, useState } from 'react'

/**
 * One devotional for each day of the year: a Bible verse (King James Version),
 * an explanation of it, and a short prayer drawn from both. They are kept by
 * month in the devotionals folder, so a visitor only downloads the month they
 * need. To change one, edit its date in that month's file.
 */
export type Devotional = {
  book: string
  chapter: number
  reference: string
  title: string
  verse: string
  devotional: string
  prayer: string
}

type Collection = Record<string, Devotional>

const months: (() => Promise<{ devotionals: Collection }>)[] = [
  () => import('./devotionals/01'), () => import('./devotionals/02'), () => import('./devotionals/03'),
  () => import('./devotionals/04'), () => import('./devotionals/05'), () => import('./devotionals/06'),
  () => import('./devotionals/07'), () => import('./devotionals/08'), () => import('./devotionals/09'),
  () => import('./devotionals/10'), () => import('./devotionals/11'), () => import('./devotionals/12'),
]

const DAY_MS = 86_400_000

/** Easter Sunday for a year, by the Gregorian calendar used in Western churches. */
export function easterSunday(year: number) {
  const golden = year % 19
  const century = Math.floor(year / 100)
  const moon = (century - Math.floor(century / 4) - Math.floor((8 * century + 13) / 25) + 19 * golden + 15) % 30
  const full = moon - (moon === 29 || (moon === 28 && golden > 10) ? 1 : 0)
  const weekday = (year + Math.floor(year / 4) + full + 2 - century + Math.floor(century / 4)) % 7
  // Counted from March 28; Date.UTC carries days past the end of March into April.
  return Date.UTC(year, 2, 28 + full - weekday)
}

/** Days counted from Easter Sunday that have a devotional of their own. */
const easterDays: Record<number, string> = {
  [-7]: 'palm', [-6]: 'holymon', [-5]: 'holytue', [-4]: 'holywed', [-3]: 'holythu', [-2]: 'goodfri', [-1]: 'holysat',
  0: 'easter', 1: 'eastermon', 49: 'pentecost',
}

/** Which devotional belongs to a date written as YYYY-MM-DD. */
export function devotionalKey(isoDate: string): { file: 'easter' | number; key: string } {
  const [year, month, day] = isoDate.split('-').map(Number)
  const offset = Math.round((Date.UTC(year, month - 1, day) - easterSunday(year)) / DAY_MS)
  const moving = easterDays[offset]
  return moving ? { file: 'easter', key: moving } : { file: month - 1, key: isoDate.slice(5) }
}

const loaded = new Map<'easter' | number, Collection>()

async function load(file: 'easter' | number) {
  const found = loaded.get(file)
  if (found) return found
  const { devotionals } = await (file === 'easter' ? import('./devotionals/easter') : months[file]())
  loaded.set(file, devotionals)
  return devotionals
}

function find(isoDate: string) {
  const { file, key } = devotionalKey(isoDate)
  return loaded.get(file)?.[key] ?? null
}

/** The devotional for a date. It is null for a moment while its month downloads. */
export function useDevotional(isoDate: string) {
  const [, update] = useState(0)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    setFailed(false)
    load(devotionalKey(isoDate).file).then(
      () => { if (current) update(value => value + 1) },
      () => { if (current) setFailed(true) },
    )
    return () => { current = false }
  }, [isoDate, attempt])

  const retry = useCallback(() => setAttempt(value => value + 1), [])
  return { devotional: find(isoDate), failed, retry }
}
