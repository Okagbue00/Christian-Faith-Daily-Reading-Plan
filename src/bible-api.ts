import type { Translation } from './scripture'

/**
 * Bible text from the Free Use Bible API (https://bible.helloao.org), which
 * needs no key. Every version listed here is in the public domain. NIV, ESV and
 * NLT are copyrighted and are not in the API, so those open on Bible Gateway.
 */
const api = 'https://bible.helloao.org/api'

type Source = string | { id: RegExp; name: RegExp }

/** A fixed API id, or how to recognise the version in the API's own list. */
const sources: Partial<Record<Translation, Source>> = {
  KJV: 'eng_kjv',
  BSB: 'BSB',
  WEB: { id: /^eng_?webp$/i, name: /^world english bible/i },
  ASV: { id: /^eng_?asv$/i, name: /american standard version/i },
  DARBY: { id: /^eng_?(dby|darby)$/i, name: /darby/i },
}

export const bookCodes: Record<string, string> = {
  Genesis: 'GEN', Exodus: 'EXO', Leviticus: 'LEV', Numbers: 'NUM', Deuteronomy: 'DEU', Joshua: 'JOS', Judges: 'JDG',
  Ruth: 'RUT', '1 Samuel': '1SA', '2 Samuel': '2SA', '1 Kings': '1KI', '2 Kings': '2KI', '1 Chronicles': '1CH',
  '2 Chronicles': '2CH', Ezra: 'EZR', Nehemiah: 'NEH', Esther: 'EST', Job: 'JOB', Psalms: 'PSA', Proverbs: 'PRO',
  Ecclesiastes: 'ECC', 'Song of Solomon': 'SNG', Isaiah: 'ISA', Jeremiah: 'JER', Lamentations: 'LAM', Ezekiel: 'EZK',
  Daniel: 'DAN', Hosea: 'HOS', Joel: 'JOL', Amos: 'AMO', Obadiah: 'OBA', Jonah: 'JON', Micah: 'MIC', Nahum: 'NAM',
  Habakkuk: 'HAB', Zephaniah: 'ZEP', Haggai: 'HAG', Zechariah: 'ZEC', Malachi: 'MAL', Matthew: 'MAT', Mark: 'MRK',
  Luke: 'LUK', John: 'JHN', Acts: 'ACT', Romans: 'ROM', '1 Corinthians': '1CO', '2 Corinthians': '2CO',
  Galatians: 'GAL', Ephesians: 'EPH', Philippians: 'PHP', Colossians: 'COL', '1 Thessalonians': '1TH',
  '2 Thessalonians': '2TH', '1 Timothy': '1TI', '2 Timothy': '2TI', Titus: 'TIT', Philemon: 'PHM', Hebrews: 'HEB',
  James: 'JAS', '1 Peter': '1PE', '2 Peter': '2PE', '1 John': '1JN', '2 John': '2JN', '3 John': '3JN', Jude: 'JUD',
  Revelation: 'REV',
}

export type Verse = { number: number; text: string }

export const canReadHere = (translation: Translation) => translation in sources

type Listed = { id: string; name?: string; englishName?: string; language?: string; numberOfBooks?: number; totalNumberOfChapters?: number }

async function fetchJson(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Bible API returned ${response.status}`)
  return response.json()
}

let list: Promise<Listed[]> | undefined

/** Looks up a version's id once, choosing a complete English Bible. */
async function findId(source: Source) {
  if (typeof source === 'string') return source
  list ??= fetchJson(`${api}/available_translations.json`).then((data: { translations: Listed[] }) => data.translations)
  const versions = await list.catch(error => {
    list = undefined
    throw error
  })
  const complete = versions.filter(item => (item.language ?? 'eng') === 'eng' && (item.numberOfBooks ?? 66) >= 66)
  const match = complete.find(item => source.id.test(item.id))
    ?? complete.find(item => source.name.test(item.englishName ?? item.name ?? ''))
  if (!match) throw new Error('This version is not in the Bible API')
  return match.id
}

const cache = new Map<string, Promise<Verse[]>>()

async function load(source: Source, code: string, chapter: number): Promise<Verse[]> {
  const id = await findId(source)
  const data = (await fetchJson(`${api}/${id}/${code}/${chapter}.simple.json`)) as {
    chapter?: { content?: { type: string; number?: number; text?: string }[] }
  }
  const verses = (data.chapter?.content ?? []).flatMap(item =>
    item.type === 'verse' && item.number !== undefined && item.text ? [{ number: item.number, text: item.text }] : [],
  )
  if (!verses.length) throw new Error('Bible API returned no verses')
  return verses
}

export function getChapter(book: string, chapter: number, translation: Translation): Promise<Verse[]> {
  const source = sources[translation]
  const code = bookCodes[book]
  if (!source || !code) return Promise.reject(new Error('This translation is not available here'))
  const key = `${translation}/${code}/${chapter}`
  let request = cache.get(key)
  if (!request) {
    request = load(source, code, chapter)
    cache.set(key, request)
    request.catch(() => cache.delete(key))
  }
  return request
}
