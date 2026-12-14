import { NextResponse } from 'next/server'
import Papa from 'papaparse'

// Fetch registrations from either a published CSV or a private Google Sheet via Service Account
// Simple in-memory cache (resets on server restart)
let CACHE: { data: any[]; lastUpdated: number; totalRows: number } | null = null

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const forceRefresh = searchParams.get('refresh') === '1'

    const csvUrl = process.env.SHEETS_CSV_URL
    if (csvUrl) {
      console.log('[registrations] Using CSV mode (SHEETS_CSV_URL present)')
      // CSV mode: no incremental append available; optionally serve cache
      if (!forceRefresh && CACHE?.data) {
        return NextResponse.json({ count: CACHE.data.length, data: CACHE.data, cached: true })
      }

      const data = await fetchFromCsv(csvUrl)
      const enriched = data
      CACHE = { data: dedupeLatest(enriched), lastUpdated: Date.now(), totalRows: enriched.length }
      return NextResponse.json({ count: CACHE.data.length, data: CACHE.data })
    }

    const saEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL
    const saKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY
    const sheetId = process.env.GOOGLE_SHEET_ID
    const sheetGid = process.env.GOOGLE_SHEET_GID

    if (saEmail && saKey && sheetId) {
      const range = await resolveRange({ saEmail, saKey, sheetId, gid: sheetGid, fallback: process.env.GOOGLE_SHEET_RANGE || 'Registrations!A:Z' })
      console.log('[registrations] Using Google Service Account mode', {
        emailPresent: Boolean(saEmail),
        keyPresent: Boolean(saKey),
        sheetId: sheetId?.slice(0, 6) + '...'
      })
      if (!forceRefresh && CACHE?.data) {
        return NextResponse.json({ count: CACHE.data.length, data: CACHE.data, cached: true })
      }

      // Try incremental append when we have a cache
      if (CACHE?.data && CACHE.totalRows >= 1) {
        const inc = await tryIncrementalAppend({ saEmail, saKey, sheetId, baseRange: range, startRow: CACHE.totalRows + 2 })
        if (inc?.appended && inc.rows && inc.rows.length > 0) {
          // Append only the new rows, then merge
          const appendedEnriched = inc.rows
          CACHE.data = dedupeLatest([...CACHE.data, ...appendedEnriched])
          CACHE.lastUpdated = Date.now()
          CACHE.totalRows += inc.rowsRawCount
          return NextResponse.json({ count: CACHE.data.length, data: CACHE.data, cached: false, appended: inc.rowsRawCount })
        }
        // Fallback to full if incremental not possible
      }

      const data = await fetchFromPrivateSheet({ saEmail, saKey, sheetId, range })
      const enriched = data
      CACHE = { data: dedupeLatest(enriched), lastUpdated: Date.now(), totalRows: enriched.length }
      return NextResponse.json({ count: CACHE.data.length, data: CACHE.data, cached: false })
    }

    return NextResponse.json(
      { error: 'No data source configured. Provide SHEETS_CSV_URL for public CSV or GOOGLE_SERVICE_ACCOUNT_EMAIL/GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY/GOOGLE_SHEET_ID for private access.' },
      { status: 500 }
    )
  } catch (err: any) {
    console.error('[registrations] Unhandled error', err)
    return NextResponse.json(
      { error: 'Unexpected server error fetching registrations', details: err?.message ?? String(err) },
      { status: 500 }
    )
  }
}

async function fetchFromCsv(csvUrl: string) {
  const res = await fetch(csvUrl, { cache: 'no-store' })
  if (!res.ok) {
    throw new Error(`Failed to fetch CSV: ${res.status} ${res.statusText}`)
  }
  const csvText = await res.text()
  const parsed = Papa.parse(csvText, { header: true, skipEmptyLines: true })
  if (parsed.errors && parsed.errors.length) {
    throw new Error(`Error parsing CSV: ${parsed.errors[0]?.message || 'parse error'}`)
  }
  const rows = (parsed.data as any[]).map((r) => normalizeRowFromObject(r))
  return selectImportant(rows)
}

async function fetchFromPrivateSheet({ saEmail, saKey, sheetId, range }: { saEmail: string; saKey: string; sheetId: string; range: string }) {
  // googleapis is only used server-side
  const { google } = await import('googleapis')

  // Private keys may contain literal \n that need conversion
  const privateKey = saKey.replace(/\\n/g, '\n')

  const auth = new google.auth.JWT({
    email: saEmail,
    key: privateKey,
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
  })

  const sheets = google.sheets({ version: 'v4', auth })
  try {
    const resp = await sheets.spreadsheets.values.get({ spreadsheetId: sheetId, range })
    const values = resp.data.values || []
    if (values.length === 0) return []
  
    const headers = (values[0] || []).map((h: any) => String(h))
    const toObject = (row: any[]) => headers.reduce<Record<string, any>>((acc, h, i) => { acc[h] = row[i] ?? ''; return acc }, {})
    const objects = values.slice(1).map((row) => toObject(row as any[]))
    const rows = objects.map((r) => normalizeRowFromObject(r))
    return selectImportant(rows)
  } catch (e: any) {
    const status = e?.code || e?.response?.status || 500
    const message = e?.message || 'Error calling Google Sheets API'
    const googleData = e?.response?.data
    console.error('[registrations] Google API error', {
      status,
      message,
      sheetId: sheetId?.slice(0, 6) + '...',
      range
    })
    throw new Error(`Google Sheets API error (${status}): ${message}${googleData ? ' | ' + JSON.stringify(googleData) : ''}`)
  }
}

// If GOOGLE_SHEET_GID is set, look up the tab title for that gid so the tab can be renamed freely
let RESOLVED_RANGE: string | null = null
async function resolveRange({ saEmail, saKey, sheetId, gid, fallback }: { saEmail: string; saKey: string; sheetId: string; gid?: string; fallback: string }) {
  if (!gid) return fallback
  if (RESOLVED_RANGE) return RESOLVED_RANGE
  const { google } = await import('googleapis')
  const auth = new google.auth.JWT({
    email: saEmail,
    key: saKey.replace(/\\n/g, '\n'),
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
  })
  const sheets = google.sheets({ version: 'v4', auth })
  const meta = await sheets.spreadsheets.get({ spreadsheetId: sheetId, fields: 'sheets.properties(sheetId,title)' })
  const tab = meta.data.sheets?.find((s) => String(s.properties?.sheetId) === String(gid).trim())
  if (!tab?.properties?.title) {
    throw new Error(`No tab with gid ${gid} found in spreadsheet ${sheetId.slice(0, 6)}...`)
  }
  const cols = fallback.includes('!') ? fallback.split('!')[1] : 'A:Z'
  RESOLVED_RANGE = `'${tab.properties.title.replace(/'/g, "''")}'!${cols}`
  return RESOLVED_RANGE
}

let debugLogged = false

function normalizeRowFromObject(r: Record<string, any>) {
  const get = (keys: string[], fallback: any = null) => {
    for (const k of keys) {
      const match = Object.keys(r).find((h) => h.trim().toLowerCase() === k)
      if (match) return (r as any)[match]
    }
    return fallback
  }
  // Fallback: first non-empty column whose header contains any of the given words
  const getLike = (words: string[]) => {
    const match = Object.keys(r).find((h) => {
      const lh = h.trim().toLowerCase()
      return words.some((w) => lh.includes(w)) && String((r as any)[h] ?? '').trim() !== ''
    })
    return match ? (r as any)[match] : null
  }

  const timestamp = get(['timestamp'])
  const fullName = get(['your full name', 'full name', 'name'])
  const age = get(['your age', 'age'])
  const contact = get(['your contact no.', 'contact', 'phone', 'mobile']) || getLike(['contact', 'mobile', 'phone', 'whatsapp', 'cell'])
  const playingStyle = get(['your playing style', 'playing style', 'style'])
  const tshirtSize = get(['your t-shirt size', 't-shirt size', 'tshirt size', 'size'])
  const photoUrl = get(['your photo', 'photo', 'image', 'photo url','column 6','your photo'])

  // Debug: Log headers and photoUrl for first row only
  if (fullName && !debugLogged) {
    console.log('[registrations] First row headers:', Object.keys(r))
    console.log('[registrations] First row photoUrl:', photoUrl)
    debugLogged = true
  }

  return { timestamp, fullName, age, contact, playingStyle, tshirtSize, photoUrl }
}

// Form names that should use the name we print everywhere else (team setup, cards).
// Keys are lower-case with single spaces.
const RENAMES: Record<string, string> = {
  'shanti dugad': 'Shantikumar Shubhash Ji Dugad',
}
const canonicalName = (name: any) => RENAMES[String(name).toLowerCase().replace(/\s+/g, ' ').trim()] || name

// Ages entered wrongly on the form (key = lower-cased registered name). Confirmed by the committee.
const AGE_FIXES: Record<string, number> = {
  'aditya jain': 35,
}
const fixedAge = (name: any, age: string | number | null) => AGE_FIXES[String(name).toLowerCase().replace(/\s+/g, ' ').trim()] ?? age

// Two different people registered with the same name: tell them apart by age.
const SAME_NAME: Array<{ name: string; age: number; to: string }> = [
  { name: 'madhur pugliya', age: 45, to: 'Madhur Pugliya Sr' },
]
const distinctName = (name: any, age: string | number | null) =>
  SAME_NAME.find((x) => x.name === String(name).toLowerCase().replace(/\s+/g, ' ').trim() && x.age === age)?.to ?? name

function selectImportant(rows: Array<{ timestamp: any; fullName: any; age: any; contact: any; playingStyle: any; tshirtSize: any; photoUrl: any }>) {
  return rows
    .filter((r) => r.fullName)
    .map((r) => {
      const name = canonicalName(r.fullName)
      const age = fixedAge(name, normalizeAge(r.age))
      return { r, name: distinctName(name, age), age }
    })
    .map(({ r, name, age }) => ({
      timestamp: r.timestamp || null,
      fullName: name,
      age,
      contact: r.contact || null,
      playingStyle: r.playingStyle || null,
      tshirtSize: r.tshirtSize || null,
      photoUrl: r.photoUrl || null,
    }))
}

function normalizeAge(age: any): string | number | null {
  if (age === null || age === undefined) return 'NA'
  let n: number | null = null
  if (typeof age === 'number') {
    n = Number.isFinite(age) ? age : null
  } else {
    const digits = String(age).match(/\d+/)?.[0]
    n = digits ? parseInt(digits, 10) : null
  }
  if (n !== null && n >= 14 && n <= 60) return n
  return 'NA'
}

// Attempt to fetch only new rows after a given start row and append them to cache
async function tryIncrementalAppend({ saEmail, saKey, sheetId, baseRange, startRow }: { saEmail: string; saKey: string; sheetId: string; baseRange: string; startRow: number }) {
  try {
    const { google } = await import('googleapis')
    const privateKey = saKey.replace(/\\n/g, '\n')
    const auth = new google.auth.JWT({
      email: saEmail,
      key: privateKey,
      scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
    })
    const sheets = google.sheets({ version: 'v4', auth })

    // Expect baseRange like: 'Form responses 1'!A:G or Registrations!A:G
    const match = baseRange.match(/^'?(.+?)'?!(\w):?(\w)?$/)
    if (!match) {
      console.log('[registrations] Incremental parse failed for range, falling back', { baseRange })
      return { appended: false }
    }
    const sheetName = match[1]
    const colStart = match[2] || 'A'
    const colEnd = match[3] || 'G'
    const incRange = `'${sheetName}'!${colStart}${startRow}:${colEnd}`

    const resp = await sheets.spreadsheets.values.get({ spreadsheetId: sheetId, range: incRange })
    const values = resp.data.values || []
    if (values.length === 0) {
      return { appended: true, rows: [], rowsRawCount: 0 }
    }

    // Fetch header row to map columns
    const headerResp = await sheets.spreadsheets.values.get({ spreadsheetId: sheetId, range: `'${sheetName}'!${colStart}1:${colEnd}1` })
    const headerValues = headerResp.data.values || []
    const headers = (headerValues[0] || []).map((h: any) => String(h))
    const toObject = (row: any[]) => headers.reduce<Record<string, any>>((acc, h, i) => { acc[h] = row[i] ?? ''; return acc }, {})
    const objects = values.map((row) => toObject(row as any[]))
    const rows = objects.map((r) => normalizeRowFromObject(r))
    const selected = selectImportant(rows)
    return { appended: true, rows: selected, rowsRawCount: values.length }
  } catch (e) {
    console.log('[registrations] Incremental append failed, will full refresh', e)
    return { appended: false }
  }
}

// Players sometimes submit the form more than once. Keep only the most recent
// submission per player. A player is the same name (case-insensitive, extra spaces
// ignored) and the same phone number, so two different people who share a name stay separate.
// (totalRows in the cache still counts raw sheet rows, for incremental appends.)
function parseTimestamp(ts: any): number {
  if (!ts) return 0
  const m = String(ts).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/)
  if (m) {
    const [, mo, d, y, h = '0', mi = '0', se = '0'] = m
    return Date.UTC(+y, +mo - 1, +d, +h, +mi, +se)
  }
  const t = Date.parse(String(ts))
  return Number.isFinite(t) ? t : 0
}

function dedupeLatest<T extends { fullName: any; timestamp: any; contact?: any }>(rows: T[]): T[] {
  // Same phone + same first and last name = same player, so "Rohan Banthia" and
  // "Rohan Dinesh Banthia" merge, while siblings sharing a phone stay separate.
  const key = (r: T) => {
    const words = String(r.fullName || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean)
    const name = words.length > 1 ? `${words[0]} ${words[words.length - 1]}` : words.join(' ')
    return name + '|' + String(r.contact || '').replace(/\D/g, '').slice(-10)
  }
  const latest = new Map<string, { row: T; at: number; idx: number }>()
  rows.forEach((row, idx) => {
    const k = key(row)
    const at = parseTimestamp(row.timestamp)
    const prev = latest.get(k)
    // later timestamp wins; on a tie, the row further down the sheet wins
    if (!prev || at > prev.at || (at === prev.at && idx > prev.idx)) latest.set(k, { row, at, idx })
  })
  return Array.from(latest.values()).sort((a, b) => a.idx - b.idx).map((v) => v.row)
}
