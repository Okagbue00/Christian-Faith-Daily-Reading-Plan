export const oldTestament: [string, number][] = [
  ['Genesis', 50], ['Exodus', 40], ['Leviticus', 27], ['Numbers', 36], ['Deuteronomy', 34],
  ['Joshua', 24], ['Judges', 21], ['Ruth', 4], ['1 Samuel', 31], ['2 Samuel', 24],
  ['1 Kings', 22], ['2 Kings', 25], ['1 Chronicles', 29], ['2 Chronicles', 36],
  ['Ezra', 10], ['Nehemiah', 13], ['Esther', 10], ['Job', 42], ['Psalms', 150],
  ['Proverbs', 31], ['Ecclesiastes', 12], ['Song of Solomon', 8], ['Isaiah', 66],
  ['Jeremiah', 52], ['Lamentations', 5], ['Ezekiel', 48], ['Daniel', 12],
  ['Hosea', 14], ['Joel', 3], ['Amos', 9], ['Obadiah', 1], ['Jonah', 4], ['Micah', 7],
  ['Nahum', 3], ['Habakkuk', 3], ['Zephaniah', 3], ['Haggai', 2], ['Zechariah', 14], ['Malachi', 4],
]

export const newTestament: [string, number][] = [
  ['Matthew', 28], ['Mark', 16], ['Luke', 24], ['John', 21], ['Acts', 28], ['Romans', 16],
  ['1 Corinthians', 16], ['2 Corinthians', 13], ['Galatians', 6], ['Ephesians', 6],
  ['Philippians', 4], ['Colossians', 4], ['1 Thessalonians', 5], ['2 Thessalonians', 3],
  ['1 Timothy', 6], ['2 Timothy', 4], ['Titus', 3], ['Philemon', 1], ['Hebrews', 13],
  ['James', 5], ['1 Peter', 5], ['2 Peter', 3], ['1 John', 5], ['2 John', 1],
  ['3 John', 1], ['Jude', 1], ['Revelation', 22],
]

export const plans = [
  {
    id: 'bible', tag: 'FULL BIBLE', title: 'Bible in a Year', icon: 'book', days: 365,
    description: 'Read the Old and New Testaments side by side, a few chapters a day.',
    books: [...oldTestament, ...newTestament],
  },
  {
    id: 'old', tag: 'OLD TESTAMENT', title: 'The Old Testament', icon: 'scroll', days: 300,
    description: 'Walk from creation to the prophets, about three chapters a day.',
    books: oldTestament,
  },
  {
    id: 'testament', tag: 'NEW TESTAMENT', title: 'The New Testament', icon: 'cross', days: 90,
    description: 'Discover the life of Jesus and the story of the early church.',
    books: newTestament,
  },
  {
    id: 'psalms', tag: 'WISDOM & WORSHIP', title: '30 Days in Psalms', icon: 'leaf', days: 30,
    description: 'Find words for prayer, praise, and every season of life.',
    books: [['Psalms', 150]] as [string, number][],
  },
  {
    id: 'proverbs', tag: 'DAILY WISDOM', title: 'Book of Proverbs', icon: 'lamp', days: 31,
    description: 'Take in a chapter of practical wisdom each day for a month.',
    books: [['Proverbs', 31]] as [string, number][],
  },
] as const

export type Plan = (typeof plans)[number]

export type Chapter = { book: string; chapter: number }
export type PlanId = Plan['id']

const DAY_MS = 86_400_000

function dayStamp(isoDate: string) {
  const [year, month, day] = isoDate.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

/** Which plan day a date falls on. The start date is day 1. */
export function planDay(start: string, isoDate: string) {
  return Math.round((dayStamp(isoDate) - dayStamp(start)) / DAY_MS) + 1
}

/** The calendar date of a plan day, as YYYY-MM-DD. */
export function planDate(start: string, day: number) {
  return new Date(dayStamp(start) + (day - 1) * DAY_MS).toISOString().slice(0, 10)
}

export function formatDate(isoDate: string, options: Intl.DateTimeFormatOptions) {
  return new Date(dayStamp(isoDate)).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' })
}

function listChapters(books: readonly (readonly [string, number])[]): Chapter[] {
  return books.flatMap(([book, count]) => Array.from({ length: count }, (_, i) => ({ book, chapter: i + 1 })))
}

const oldChapters = listChapters(oldTestament)
const newChapters = listChapters(newTestament)

/** The whole Bible in order, and each chapter's number in it, starting at 1. */
export const library = [...oldChapters, ...newChapters]
const numbers = new Map(library.map(({ book, chapter }, i) => [`${book} ${chapter}`, i + 1]))
export const chapterId = ({ book, chapter }: Chapter) => numbers.get(`${book} ${chapter}`)!

export type YearDay = { old: Chapter[]; new: Chapter[] }

/**
 * Both testaments side by side for 365 days: 2–3 Old Testament chapters every
 * day, and one New Testament chapter each weekday. Any 365 days in a row hold
 * at least 260 weekdays, which is exactly the number of New Testament chapters.
 */
export function yearSchedule(start: string): YearDay[] {
  let weekdays = 0
  return Array.from({ length: 365 }, (_, index) => {
    const weekday = new Date(dayStamp(start) + index * DAY_MS).getUTCDay()
    const old = oldChapters.slice(
      Math.floor((index * oldChapters.length) / 365),
      Math.floor(((index + 1) * oldChapters.length) / 365),
    )
    const isWeekday = weekday !== 0 && weekday !== 6
    const next = isWeekday ? newChapters[weekdays++] : undefined
    return { old, new: next ? [next] : [] }
  })
}

export function chaptersFor(plan: Plan, day: number): Chapter[] {
  const chapters = listChapters(plan.books)
  return chapters.slice(
    Math.floor(((day - 1) * chapters.length) / plan.days),
    Math.floor((day * chapters.length) / plan.days),
  )
}

/** Turns chapters into readable references such as "Genesis 8–10". */
export function describe(chapters: Chapter[]) {
  const groups: { book: string; first: number; last: number }[] = []
  for (const { book, chapter } of chapters) {
    const preceding = groups.at(-1)
    if (preceding?.book === book) preceding.last = chapter
    else groups.push({ book, first: chapter, last: chapter })
  }
  return groups.map(({ book, first, last }) => `${book} ${first}${last === first ? '' : `–${last}`}`)
}

export const translations = [
  ['KJV', 'King James Version'],
  ['BSB', 'Berean Standard Bible'],
  ['WEB', 'World English Bible'],
  ['ASV', 'American Standard Version'],
  ['DARBY', 'Darby Bible'],
  ['NIV', 'New International Version'],
  ['ESV', 'English Standard Version'],
  ['NLT', 'New Living Translation'],
] as const

export type Translation = (typeof translations)[number][0]

/** The first day of someone's Bible in a Year, and the translation they read it in. */
export type ReadingSettings = { start: string; translation: Translation }

/** A date on this device's clock, as YYYY-MM-DD. */
export function localDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function bibleLink(reference: string, translation: Translation = 'KJV') {
  return `https://www.biblegateway.com/passage/?search=${encodeURIComponent(reference.replaceAll('–', '-'))}&version=${translation}`
}
