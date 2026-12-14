// Player profiles for JCL 2026: links each registered player to their CricHeroes stats from past
// seasons and their previous auction price, then derives an impact score, a "fair price", and
// team-strength numbers. Pure functions + a loader that works in the browser and on the server.

import Papa from 'papaparse'

export const SEASONS = [
  { year: 2025, id: '1755406', weight: 0.5 },
  { year: 2024, id: '1243558', weight: 0.3 },
  { year: 2023, id: '840910', weight: 0.2 },
] as const

// Previous auctions, newest first. Prices are in the same points currency as the live auction.
// Each CSV needs Full Name, Team, Points, Age Category. Retained players have no Points and are skipped.
// 2025 comes from the admin page's "Teams & Players" export (14 Dec 2025).
export const PAST_AUCTIONS = [
  { year: 2025, file: 'JCL 2025 Auction results.csv', purse: 11000 },
  { year: 2024, file: 'JCL 2k24 Final Players List For Owners - Auction sheet.csv', purse: 11000 },
] as const

const DEFAULT_PURSE = 11000
const MIN_PRICE = 100

export type Registration = {
  fullName: string
  contact?: string | number | null
  age?: string | number | null
  playingStyle?: string | null
  photoUrl?: string | null
  serialNumber?: number
}

export type SeasonLine = {
  year: number
  team: string | null
  matches: number
  runs: number
  balls: number
  highest: number
  fours: number
  sixes: number
  fifties: number
  strikeRate: number
  wickets: number
  overs: number
  economy: number
  dots: number
  catches: number
  runOuts: number
  stumpings: number
  mvpBat: number
  mvpBowl: number
  mvpField: number
  mvpTotal: number
}

export type PlayerProfile = {
  key: string
  fullName: string
  age: number | null
  over35: boolean
  role: string | null
  photoUrl: string | null
  serialNumber?: number
  seasons: SeasonLine[]
  career: { matches: number; runs: number; wickets: number; catches: number; sixes: number; highest: number; bestStrikeRate: number }
  impact: { bat: number; bowl: number; field: number; total: number } | null
  lastAuction: { year: number; team: string; price: number; retained?: boolean } | null
  fairPrice: number
  confidence: 'high' | 'medium' | 'low'
  isNew: boolean
}

/** What /api/players/profiles returns: the fair price stays null until the player is sold. */
export type PublicProfile = Omit<PlayerProfile, 'fairPrice'> & { fairPrice: number | null }

export type ProfileData = {
  stats: Record<number, { batting: any[]; bowling: any[]; fielding: any[]; mvp: any[] }>
  auctions: Record<number, any[]>
  mapping: any
  aliases: Record<string, string[]>
}

export const normName = (s: any) =>
  String(s || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const num = (v: any) => {
  const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, ''))
  return Number.isFinite(n) ? n : 0
}

const parseCsv = (text: string) => Papa.parse(text, { header: true, skipEmptyLines: true }).data as any[]

/** Loads every static data file. `fetchText(path)` lets the same code run in the browser or a route handler. */
export async function loadProfileData(fetchText: (path: string) => Promise<string>): Promise<ProfileData> {
  const safe = async (p: string) => {
    try {
      return await fetchText(p)
    } catch {
      return ''
    }
  }
  const stats: ProfileData['stats'] = {}
  await Promise.all(
    SEASONS.map(async (s) => {
      const [batting, bowling, fielding, mvp] = await Promise.all(
        ['batting', 'bowling', 'fielding', 'mvp'].map(async (c) => parseCsv(await safe(`/data/${s.id}_${c}_leaderboard.csv`)))
      )
      stats[s.year] = { batting, bowling, fielding, mvp }
    })
  )
  const auctions: ProfileData['auctions'] = {}
  await Promise.all(PAST_AUCTIONS.map(async (a) => (auctions[a.year] = parseCsv(await safe(`/data/${encodeURIComponent(a.file)}`)))))
  const json = async (p: string) => {
    try {
      return JSON.parse(await safe(p))
    } catch {
      return {}
    }
  }
  const [mapping, aliasesRaw] = await Promise.all([json('/data/name_mapping.json'), json('/data/player_aliases.json')])
  const aliases: Record<string, string[]> = {}
  for (const [k, v] of Object.entries(aliasesRaw || {})) if (Array.isArray(v)) aliases[normName(k)] = v as string[]
  return { stats, auctions, mapping, aliases }
}

export function namesFor(reg: string, year: number, data: ProfileData) {
  const n = normName(reg)
  const out = new Set<string>([n, ...(data.aliases[n] || []).map(normName)])
  const fromMap = (obj: any) => {
    const k = Object.keys(obj || {}).find((x) => normName(x) === n)
    for (const v of k ? obj[k] || [] : []) out.add(normName(v))
  }
  fromMap(data.mapping?.[`reg_to_${year}`])
  if (year === 2023) fromMap(data.mapping?.jcl_2024_to_2023)
  if (year === 2024) fromMap(data.mapping?.jcl_2023_to_2024)
  return out
}

function seasonLine(year: number, names: Set<string>, data: ProfileData): SeasonLine | null {
  const s = data.stats[year]
  if (!s) return null
  const find = (rows: any[], col = 'name') => rows.find((r) => names.has(normName(r[col])))
  const bat = find(s.batting)
  const bowl = find(s.bowling)
  const field = find(s.fielding)
  const mvp = find(s.mvp, 'Player Name')
  if (!bat && !bowl && !field && !mvp) return null
  const matches = Math.max(num(bat?.total_match), num(bowl?.total_match), num(field?.total_match), num(mvp?.Matches))
  if (!matches) return null
  return {
    year,
    team: bat?.team_name || bowl?.team_name || mvp?.['Team Name'] || null,
    matches,
    runs: num(bat?.total_runs),
    balls: num(bat?.ball_faced),
    highest: num(bat?.highest_run),
    fours: num(bat?.['4s']),
    sixes: num(bat?.['6s']),
    fifties: num(bat?.['50s']) + num(bat?.['100s']),
    strikeRate: num(bat?.strike_rate),
    wickets: num(bowl?.total_wickets),
    overs: num(bowl?.overs),
    economy: num(bowl?.economy),
    dots: num(bowl?.dot_balls),
    catches: num(field?.total_catches) || num(field?.catches),
    runOuts: num(field?.run_outs),
    stumpings: num(field?.stumpings),
    mvpBat: num(mvp?.Batting),
    mvpBowl: num(mvp?.Bowling),
    mvpField: num(mvp?.Fielding),
    mvpTotal: num(mvp?.Total),
  }
}

const phone10 = (v: unknown) => String(v ?? '').replace(/\D/g, '').slice(-10)
// Auction CSVs in public/ store a hash of the phone, not the number (FNV-1a of "jcl:" + last 10 digits).
const phoneKey = (ten: string) => {
  let h = 0x811c9dc5
  for (const c of 'jcl:' + ten) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0
  return h.toString(16).padStart(8, '0')
}

/**
 * Most recent auction row for a player. Matches on (hashed) phone number when the sheet has one (names are
 * spelled differently every year), requiring one shared name word so siblings on one phone stay apart.
 * Retained players count at their retention price.
 */
function lastAuction(reg: Registration, data: ProfileData) {
  const ph = phone10(reg.contact)
  const key = ph.length === 10 ? phoneKey(ph) : ''
  const words = new Set(normName(reg.fullName).split(' '))
  for (const a of PAST_AUCTIONS) {
    const names = namesFor(reg.fullName, a.year, data)
    const rows = data.auctions[a.year] || []
    const row =
      (key &&
        rows.find((r) => r['Phone Key'] === key && normName(r['Full Name']).split(' ').some((w) => w.length > 2 && words.has(w)))) ||
      rows.find((r) => names.has(normName(r['Full Name'])))
    if (!row) continue
    const scale = (n: number) => Math.round((n * DEFAULT_PURSE) / a.purse)
    if (num(row.Points) > 0) return { year: a.year, team: String(row.Team || '').trim(), price: scale(num(row.Points)), purse: a.purse }
    if (num(row['Retention Points']) > 0)
      return { year: a.year, team: String(row.Team || '').trim(), price: scale(num(row['Retention Points'])), purse: a.purse, retained: true }
  }
  return null
}

const ageOf = (r: Registration) => {
  const n = typeof r.age === 'number' ? r.age : parseInt(String(r.age ?? ''), 10)
  return Number.isFinite(n) ? n : null
}

/** Recency-weighted per-match CricHeroes MVP points, shrunk toward a modest prior for small samples. */
function impactOf(seasons: SeasonLine[]) {
  if (!seasons.length) return null
  let w = 0
  let m = 0
  const acc = { bat: 0, bowl: 0, field: 0 }
  for (const s of seasons) {
    const sw = SEASONS.find((x) => x.year === s.year)?.weight ?? 0.1
    w += sw
    m += s.matches
    acc.bat += (sw * s.mvpBat) / s.matches
    acc.bowl += (sw * s.mvpBowl) / s.matches
    acc.field += (sw * s.mvpField) / s.matches
  }
  // Shrink toward a low prior: 4 matches' worth of "average fringe player", so a hot 3-match cameo doesn't outrank a proven regular.
  const k = 4
  const prior = { bat: 1.2, bowl: 0.8, field: 0.3 }
  const shrink = (x: number, p: number) => (m * x + k * p) / (m + k)
  const bat = shrink(acc.bat / w, prior.bat)
  const bowl = shrink(acc.bowl / w, prior.bowl)
  const field = shrink(acc.field / w, prior.field)
  return { bat, bowl, field, total: bat + bowl + field }
}

function quantile(sorted: number[], p: number) {
  if (!sorted.length) return MIN_PRICE
  const i = Math.min(sorted.length - 1, Math.max(0, p * (sorted.length - 1)))
  const lo = Math.floor(i)
  const hi = Math.ceil(i)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo)
}

const roundTo100 = (n: number) => Math.max(MIN_PRICE, Math.round(n / 100) * 100)

/**
 * Builds profiles for everyone registered. Fair price = where the player's impact ranks among this
 * year's pool, read off the historical price curve for their age group, blended with what they last
 * sold for, and scaled to this year's purse.
 */
export function buildProfiles(regs: Registration[], data: ProfileData, opts: { purse?: number } = {}): PlayerProfile[] {
  const purseScale = (opts.purse || DEFAULT_PURSE) / DEFAULT_PURSE
  const base = regs.map((r) => {
    const seasons = SEASONS.map((s) => seasonLine(s.year, namesFor(r.fullName, s.year, data), data)).filter(Boolean) as SeasonLine[]
    const age = ageOf(r)
    return { r, seasons, age, over35: age !== null && age >= 35, impact: impactOf(seasons), last: lastAuction(r, data) }
  })

  // historical price curves per age group (from past auctions, in today's purse terms)
  const curve = (over35: boolean) =>
    PAST_AUCTIONS.flatMap((a) =>
      (data.auctions[a.year] || [])
        .filter((row) => /35/.test(String(row['Age Category'] || '')) === over35)
        .map((row) => (num(row.Points) * DEFAULT_PURSE) / a.purse)
        .filter((n) => n > 0)
    ).sort((a, b) => a - b)
  const curves = { young: curve(false), senior: curve(true) }

  // impact percentile within the same age group of this year's pool
  const pct = (b: (typeof base)[number]) => {
    const peers = base.filter((x) => x.over35 === b.over35 && x.impact).map((x) => x.impact!.total)
    if (!b.impact || peers.length < 2) return null
    const below = peers.filter((v) => v < b.impact!.total).length
    return below / (peers.length - 1)
  }

  return base.map((b) => {
    const c = b.over35 ? curves.senior : curves.young
    const p = pct(b)
    const matches = b.seasons.reduce((a, s) => a + s.matches, 0)
    let fair: number
    let confidence: PlayerProfile['confidence']
    if (p === null) {
      // new to JCL: priced like a lower-middle pick, nudged by previous price if any
      fair = quantile(c, 0.2)
      if (b.last) fair = 0.5 * fair + 0.5 * b.last.price
      confidence = 'low'
    } else {
      // stretch the top a little: stars go for disproportionately more at auctions
      fair = quantile(c, Math.pow(p, 1.15))
      if (b.last) fair = 0.7 * fair + 0.3 * b.last.price
      confidence = matches >= 8 ? 'high' : 'medium'
    }
    const s = b.seasons
    return {
      key: normName(b.r.fullName),
      fullName: b.r.fullName.trim(),
      age: b.age,
      over35: b.over35,
      role: b.r.playingStyle || null,
      photoUrl: b.r.photoUrl || null,
      serialNumber: b.r.serialNumber,
      seasons: s,
      career: {
        matches,
        runs: s.reduce((a, x) => a + x.runs, 0),
        wickets: s.reduce((a, x) => a + x.wickets, 0),
        catches: s.reduce((a, x) => a + x.catches, 0),
        sixes: s.reduce((a, x) => a + x.sixes, 0),
        highest: Math.max(0, ...s.map((x) => x.highest)),
        bestStrikeRate: Math.max(0, ...s.filter((x) => x.balls >= 20).map((x) => x.strikeRate)),
      },
      impact: b.impact,
      lastAuction: b.last ? { year: b.last.year, team: b.last.team, price: b.last.price, ...(b.last.retained ? { retained: true } : {}) } : null,
      fairPrice: roundTo100(fair * purseScale),
      confidence,
      isNew: s.length === 0,
    }
  })
}

// ---------- verdicts & team strength ----------

export const TONE = {
  green: '#22C55E',
  teal: '#14B8A6',
  gold: '#FBBF24',
  orange: '#F97316',
  red: '#EF4444',
} as const

export type Verdict = { label: 'STEAL!' | 'GREAT BUY' | 'FAIR PRICE' | 'DECENT BUY' | 'PREMIUM'; tone: 'green' | 'teal' | 'gold' | 'orange' | 'red'; needle: number }

/** needle: -1 (massive steal) … 0 (fair) … +1 (big premium) */
/** Prices below this are never labelled PREMIUM. */
export const PREMIUM_FROM = 500

export function verdict(price: number, fair: number): Verdict {
  const r = price / Math.max(fair, 1)
  const needle = Math.max(-1, Math.min(1, Math.log2(r) / 1.5))
  if (r <= 0.7) return { label: 'STEAL!', tone: 'green', needle }
  if (r <= 0.9) return { label: 'GREAT BUY', tone: 'teal', needle }
  if (r <= 1.15) return { label: 'FAIR PRICE', tone: 'gold', needle }
  // Under 500 points is never called a premium (committee's call): it's a decent buy, needle kept near fair.
  if (price < PREMIUM_FROM) return { label: 'DECENT BUY', tone: 'gold', needle: Math.min(needle, 0.12) }
  // Anything above fair is a "premium" — no harsher label, players and owners see these cards.
  return { label: 'PREMIUM', tone: 'orange', needle }
}

export const AXES = ['Batting', 'Bowling', 'Fielding', 'Experience', 'Value'] as const

export type TeamStrength = {
  team: string
  players: number
  axes: Record<(typeof AXES)[number], number> // 0..100, relative to the strongest team
  raw: { bat: number; bowl: number; field: number; matches: number; value: number }
  overall: number
}

/** members: profile + price paid (retained/owner players can pass price 0 with countsForValue=false). */
export function teamStrengths(teams: Record<string, Array<{ profile: PublicProfile; price: number | null }>>): TeamStrength[] {
  const topSum = (xs: number[], n: number) => xs.sort((a, b) => b - a).slice(0, n).reduce((a, b) => a + b, 0)
  const raw = Object.entries(teams).map(([team, members]) => {
    const imp = members.map((m) => m.profile.impact || { bat: 0.8, bowl: 0.5, field: 0.2, total: 1.5 })
    const priced = members.filter((m) => m.price !== null)
    return {
      team,
      players: members.length,
      raw: {
        bat: topSum(imp.map((i) => i.bat), 6),
        bowl: topSum(imp.map((i) => i.bowl), 5),
        field: topSum(imp.map((i) => i.field), 7),
        matches: members.reduce((a, m) => a + m.profile.career.matches, 0),
        value: priced.reduce((a, m) => a + ((m.profile.fairPrice ?? m.price ?? 0) - (m.price || 0)), 0),
      },
    }
  })
  const max = (k: keyof (typeof raw)[number]['raw']) => Math.max(1e-6, ...raw.map((r) => r.raw[k]))
  const vMin = Math.min(0, ...raw.map((r) => r.raw.value))
  const vMax = Math.max(1, ...raw.map((r) => r.raw.value))
  return raw.map((r) => {
    const axes = {
      Batting: Math.round((100 * r.raw.bat) / max('bat')),
      Bowling: Math.round((100 * r.raw.bowl) / max('bowl')),
      Fielding: Math.round((100 * r.raw.field) / max('field')),
      Experience: Math.round((100 * r.raw.matches) / max('matches')),
      Value: Math.round((100 * (r.raw.value - vMin)) / (vMax - vMin || 1)),
    }
    return { ...r, axes, overall: Math.round((axes.Batting + axes.Bowling + axes.Fielding + axes.Experience) / 4) }
  })
}

/** Players attached to each team right now: owners who play, retentions, and buys. */
export function teamRosters<P extends PublicProfile>(state: any, byKey: Map<string, P>) {
  const out: Record<string, Array<{ profile: P; price: number | null }>> = {}
  for (const team of Object.keys(state?.teams || {})) {
    const list: Array<{ profile: P; price: number | null }> = []
    const seen = new Set<string>()
    const add = (name: string, price: number | null) => {
      const k = normName(name)
      const p = byKey.get(k)
      if (p && !seen.has(k)) {
        seen.add(k)
        list.push({ profile: p, price })
      }
    }
    const owner = state?.owners?.[team]
    if (owner?.playing) add(owner.name, null)
    for (const r of state?.retentions?.[team] || []) add(r.fullName, null)
    for (const p of state.teams[team].players || []) add(p.fullName, p.points)
    out[team] = list
  }
  return out
}
