// JCL Fantasy, Dream11-style: fans build a squad of 11 from the auction's teams with 11,000 points,
// like a team owner. Slots: 1 base player under 35, 1 base player 35+, then by auction price
// 1 above 2500, 2 from 800–2500, 3 from 300–700, 3 from 50–200 (bids move in 100s, so no gaps). At least 3 players aged 35+.
// Captain 2x, vice-captain 1.5x. Points are Dream11-style, read live from CricHeroes scorecards.
//
// Opens when the auction begins. Locks 25 Dec 2026 6 PM IST (or FANTASY_LOCK_AT). Uploading a
// scorecard never locks squads, so a test upload is harmless.

import { kv } from '@/lib/kv'
import { fanNames } from '@/lib/fans'
import { getProfileData, getProfiles } from '@/lib/profilesServer'
import { namesFor, normName, PlayerProfile, SEASONS } from '@/lib/playerProfiles'
import TEST_2025 from '@/public/data/fantasy_test_2025.json'
import { cleanName, fetchMatch, matchIdOf, matchPoints, MatchData, PlayerLine, tournamentIdOf, tournamentMatchIds } from '@/lib/cricheroes'

const SQUADS = 'fantasy:squads:v2' // hash phone -> Squad
const LIVE = 'fantasy:live:v1' // LiveStore
const MAP = 'fantasy:chmap:v1' // hash "id:123" | "name:x" -> pool key ('' = not a JCL player)

/**
 * 'test' is the practice copy on /fantasy/test: always open, never locks, practice prices for every
 * registered player, points from the JCL 2025 CricHeroes tournament, and its own squads.
 */
export type Mode = 'live' | 'test'
const TEST_TOURNAMENT = '1755406' // JCL 2025 on CricHeroes
const squadsKey = (m: Mode) => (m === 'test' ? 'fantasy:squads:test' : SQUADS)
const liveKey = (m: Mode) => (m === 'test' ? 'fantasy:live:test' : LIVE)

export type SlotId = 'base' | 'base35' | 'a' | 'b' | 'c' | 'd'
export const SLOTS: Array<{ id: SlotId; label: string; hint: string; count: number }> = [
  { id: 'base', label: 'Base player · under 35', hint: 'One of the 8 under-35 base players', count: 1 },
  { id: 'base35', label: 'Base player · 35+', hint: 'One of the 8 base players aged 35+', count: 1 },
  { id: 'a', label: 'Sold above 2500', hint: 'The big buys', count: 1 },
  { id: 'b', label: 'Sold 800 – 2500', hint: '', count: 2 },
  { id: 'c', label: 'Sold 300 – 700', hint: '', count: 3 },
  { id: 'd', label: 'Sold 50 – 200', hint: 'The bargains', count: 3 },
]
export const RULES = { size: 11, budget: 11000, min35: 3 } as const

export type Squad = { players: string[]; captain: string; vice: string; savedAt: string }
export type PoolPlayer = {
  key: string
  name: string
  role: string | null
  team: string
  photoUrl: string | null
  cost: number
  slot: SlotId
  over35: boolean
  points: number | null
  /** Every match the player was in, with what they did. Set once scoring is on. */
  games?: Game[]
}
/** One player's match: what they did, and the points it earned (before captain / vice-captain). */
export type Game = { match: string; points: number; bat: number; bowl: number; field: number; batted: boolean } & Record<(typeof STATS)[number], number>
const STATS = ['runs', 'balls', 'fours', 'sixes', 'wickets', 'maidens', 'catches', 'stumpings', 'runOuts'] as const
type LiveStore = {
  tournament: string | null
  extra: string[]
  scannedAt: number
  error: string | null
  matches: Record<string, MatchData & { fetchedAt: number; error?: string }>
}

// Prices are multiples of 100, so 701–799 and 201–299 never happen; they fall to the lower band.
const slotFor = (price: number): SlotId => (price > 2500 ? 'a' : price >= 800 ? 'b' : price >= 300 ? 'c' : 'd')

/** Squads lock at the first match: 25 Dec 2026, 6 PM IST (FANTASY_LOCK_AT overrides). */
const DEFAULT_LOCK_AT = '2026-12-25T18:00:00+05:30'
export function lockTime(): number | null {
  const t = Date.parse(process.env.FANTASY_LOCK_AT || DEFAULT_LOCK_AT)
  return Number.isFinite(t) ? t : null
}

// ---------- live scores ----------

export async function liveStore(mode: Mode = 'live'): Promise<LiveStore> {
  const s: any = (await kv.get(liveKey(mode))) || {}
  return { tournament: s.tournament || (mode === 'test' ? TEST_TOURNAMENT : null), extra: s.extra || [], scannedAt: s.scannedAt || 0, error: s.error || null, matches: s.matches || {} }
}
const saveLive = (s: LiveStore, mode: Mode = 'live') => kv.set(liveKey(mode), s)

/** Pull new and live matches from CricHeroes, at most once a minute (or now, with force). */
export async function refreshLive(force = false, mode: Mode = 'live') {
  // Practice page: JCL 2025 scorecards saved in the repo (CricHeroes refuses requests from our servers).
  if (mode === 'test') return { tournament: TEST_TOURNAMENT, extra: [], scannedAt: 0, error: null, matches: TEST_2025 as any } as LiveStore
  const s = await liveStore(mode)
  if (!s.tournament && !s.extra.length) return s
  if (!force && Date.now() - s.scannedAt < 60_000) return s
  s.scannedAt = Date.now()
  await saveLive(s, mode) // claim this minute so parallel requests don't all hit CricHeroes
  try {
    const ids = new Set(s.extra)
    if (s.tournament) for (const id of await tournamentMatchIds(s.tournament)) ids.add(id)
    const todo = Array.from(ids).filter((id) => s.matches[id]?.status !== 'past' || force)
    // A few at a time, so a first run over a whole tournament stays quick.
    for (let i = 0; i < todo.length; i += 4) {
      await Promise.all(
        todo.slice(i, i + 4).map(async (id) => {
          try {
            s.matches[id] = { ...(await fetchMatch(id)), fetchedAt: Date.now() }
          } catch (e: any) {
            s.matches[id] = { ...(s.matches[id] || { id, title: `Match ${id}`, status: 'unknown', summary: '', players: [] }), fetchedAt: Date.now(), error: e?.message || String(e) }
          }
        })
      )
    }
    s.error = null
  } catch (e: any) {
    s.error = e?.message || String(e)
  }
  await saveLive(s, mode)
  return s
}

export async function setTournament(link: string) {
  const s = await liveStore()
  const id = link ? tournamentIdOf(link) : null
  if (link && !id) throw new Error('That does not look like a CricHeroes tournament link')
  s.tournament = id
  await saveLive(s)
  return refreshLive(true)
}
export async function addMatch(link: string) {
  const id = matchIdOf(link)
  if (!id) throw new Error('That does not look like a CricHeroes match link')
  const s = await liveStore()
  if (!s.extra.includes(id)) s.extra.push(id)
  await saveLive(s)
  return refreshLive(true)
}
export async function removeMatch(id: string) {
  const s = await liveStore()
  s.extra = s.extra.filter((x) => x !== id)
  delete s.matches[id]
  await saveLive(s)
  return s
}
/** A scorecard PDF uploaded on the desk (CricHeroes "Download Scorecard"); replaces that match if uploaded again. */
export async function addUploadedMatch(m: MatchData) {
  const s = await liveStore()
  s.matches[m.id] = { ...m, fetchedAt: Date.now(), uploaded: true } as any
  await saveLive(s)
  return s
}
export const mapPlayer = (ref: string, key: string | null) => (key === null ? kv.hdel(MAP, ref) : kv.hset(MAP, ref, key))


// ---------- who is who ----------

function editDistance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}

const refOf = (l: PlayerLine) => (l.chId ? `id:${l.chId}` : `name:${cleanName(l.name).toLowerCase()}`)

/** Resolve CricHeroes players to pool players: desk mapping, past CricHeroes ids, names/aliases, initial + surname. */
async function resolver(req: Request, pool: PoolPlayer[]) {
  const manual: Record<string, string> = (await kv.hgetall(MAP)) || {}
  const data = await getProfileData(req)
  const byId = new Map<number, string>()
  const byName = new Map<string, string>()
  for (const p of pool) {
    for (const s of SEASONS) {
      const names = namesFor(p.name, s.year, data)
      for (const n of names) if (!byName.has(n)) byName.set(n, p.key)
      const st = data.stats[s.year]
      for (const rows of st ? [st.batting, st.bowling, st.fielding] : [])
        for (const r of rows) if (r.player_id && names.has(normName(r.name))) byId.set(Number(r.player_id), p.key)
    }
    byName.set(p.key, p.key)
  }
  const keys = new Set(pool.map((p) => p.key))
  return (l: PlayerLine): string | null | undefined => {
    const ref = refOf(l)
    if (ref in manual) return manual[ref] && keys.has(manual[ref]) ? manual[ref] : null // null = marked "not a JCL player"
    if (l.chId && byId.has(l.chId)) return byId.get(l.chId)!
    const n = normName(cleanName(l.name))
    if (byName.has(n)) return byName.get(n)!
    // "A Puglia" -> the only pool player whose first name starts with A and surname is Puglia
    const w = n.split(' ')
    if (w.length >= 2) {
      const last = w[w.length - 1]
      const hits = pool.filter((p) => {
        const pw = p.key.split(' ')
        return pw[pw.length - 1] === last && pw[0].startsWith(w[0])
      })
      if (hits.length === 1) return hits[0].key
      // "Sidhu Puglia" -> "Siddhu Puglia": same surname, first name off by at most 2 letters
      const close = pool.filter((p) => {
        const pw = p.key.split(' ')
        return pw[pw.length - 1] === last && w[0].length >= 4 && editDistance(pw[0], w[0]) <= 2
      })
      if (close.length === 1) return close[0].key
    }
    return undefined // unknown
  }
}

/** Points per pool player per match, and CricHeroes players we couldn't place. */
export async function scoring(req: Request, pool: PoolPlayer[], live: LiveStore) {
  const resolve = await resolver(req, pool)
  const perPlayer = new Map<string, Game[]>()
  const unmatched = new Map<string, { ref: string; name: string; team: string; points: number }>()
  const matches = Object.values(live.matches).filter((m) => m.players?.length)
  for (const m of matches) {
    for (const l of m.players) {
      const { bat, bowl, field, total: pts } = matchPoints(l)
      const key = resolve(l)
      if (key) {
        const list = perPlayer.get(key) || []
        const same = list.find((x) => x.match === m.id)
        if (same) {
          // The same player on two lines, e.g. a fielder the scorecard only knows by name.
          same.points += pts
          same.bat += bat
          same.bowl += bowl
          same.field += field
          same.batted ||= l.batted
          for (const s of STATS) same[s] += l[s] || 0
        } else {
          const stats = Object.fromEntries(STATS.map((s) => [s, l[s] || 0])) as Record<(typeof STATS)[number], number>
          list.push({ match: m.id, points: pts, bat, bowl, field, batted: Boolean(l.batted), ...stats })
        }
        perPlayer.set(key, list)
      } else if (key === undefined) {
        const ref = refOf(l)
        const u = unmatched.get(ref) || { ref, name: l.name, team: l.team, points: 0 }
        u.points += pts
        unmatched.set(ref, u)
      }
    }
  }
  return { scoring: matches.length > 0, perPlayer, unmatched: Array.from(unmatched.values()).sort((a, b) => b.points - a.points) }
}

// ---------- pool, squads, leaderboard ----------

/** Base players and everyone sold so far, with their fantasy cost and slot. */
export async function pool(req: Request, mode: Mode = 'live'): Promise<PoolPlayer[]> {
  const profiles: PlayerProfile[] = await getProfiles(req)
  const byKey = new Map(profiles.map((p) => [p.key, p]))
  const state: any = (await kv.get('auction:state:v1')) || {}
  const fee = { below35: Number(state.settings?.feeBelow35) || 2500, '35plus': Number(state.settings?.fee35) || 1000 }
  const out = new Map<string, PoolPlayer>()
  const add = (name: string, team: string, cost: number, slot: SlotId, over35: boolean) => {
    const key = normName(name)
    if (out.has(key)) return
    const p = byKey.get(key)
    out.set(key, { key, name: p?.fullName || String(name).trim(), role: p?.role || null, team, photoUrl: p?.photoUrl || null, cost, slot, over35, points: null })
  }
  for (const [team, list] of Object.entries<any[]>(state.retentions || {}))
    for (const r of list || []) {
      const over = r.category === '35plus'
      add(r.fullName, team, over ? fee['35plus'] : fee.below35, over ? 'base35' : 'base', over)
    }
  if (mode === 'test') {
    // Practice: every other registered player, priced from the AI fair price, spread over the 8 teams.
    const teams = Object.keys(state.retentions || {}).length ? Object.keys(state.retentions) : ['Practice XI']
    const withdrawn = new Set((state.withdrawn || []).map((w: any) => normName(w.fullName)))
    // The 3 highest fair prices become the "above 2500" buys (2800/2700/2600); everyone else stays at
    // or below 2500.
    profiles
      .filter((p) => !out.has(p.key) && !withdrawn.has(p.key))
      .sort((a, b) => b.fairPrice - a.fairPrice)
      .forEach((p, i) => {
        const price = i < 3 ? 2800 - i * 100 : Math.min(2500, Math.max(100, Math.round(p.fairPrice / 100) * 100))
        add(p.fullName, teams[i % teams.length], price, slotFor(price), p.over35)
      })
  } else
    for (const [team, t] of Object.entries<any>(state.teams || {}))
      for (const s of t.players || []) {
        const price = Number(s.points) || 0
        add(s.fullName, team, price, slotFor(price), Boolean(byKey.get(normName(s.fullName))?.over35))
      }
  return Array.from(out.values()).sort((a, b) => b.cost - a.cost || a.name.localeCompare(b.name))
}

export function validate(body: any, players: PoolPlayer[]): Squad | { error: string } {
  const picks: string[] = Array.isArray(body?.players) ? Array.from(new Set(body.players.map(String))) : []
  const byKey = new Map(players.map((p) => [p.key, p]))
  if (picks.some((k) => !byKey.has(k))) return { error: 'One of your players is no longer available — please re-check your team' }
  if (picks.length !== RULES.size) return { error: `Pick exactly ${RULES.size} players` }
  for (const s of SLOTS) {
    const n = picks.filter((k) => byKey.get(k)!.slot === s.id).length
    if (n !== s.count) return { error: `Pick ${s.count} from “${s.label}” (you have ${n})` }
  }
  const spent = picks.reduce((a, k) => a + byKey.get(k)!.cost, 0)
  if (spent > RULES.budget) return { error: `Your team costs ${spent} — the budget is ${RULES.budget}` }
  const old = picks.filter((k) => byKey.get(k)!.over35).length
  if (old < RULES.min35) return { error: `Pick at least ${RULES.min35} players aged 35+ (you have ${old})` }
  const captain = String(body?.captain || '')
  const vice = String(body?.vice || '')
  if (!picks.includes(captain)) return { error: 'Choose a captain from your 11' }
  if (!picks.includes(vice)) return { error: 'Choose a vice-captain from your 11' }
  if (captain === vice) return { error: 'Captain and vice-captain must be different players' }
  return { players: picks, captain, vice, savedAt: new Date().toISOString() }
}

export const saveSquad = (phone: string, s: Squad, mode: Mode = 'live') => kv.hset(squadsKey(mode), phone, s)
export const getSquad = async (phone: string, mode: Mode = 'live'): Promise<Squad | null> => (await kv.hget(squadsKey(mode), phone)) || null

export function squadPoints(s: Squad, pts: Map<string, number>) {
  return Math.round(s.players.reduce((a, k) => a + (pts.get(k) || 0) * (k === s.captain ? 2 : k === s.vice ? 1.5 : 1), 0))
}

/** `showTeams` puts everyone's picks on the board. Only pass true once teams are locked, so nobody can copy a team. */
export async function leaderboard(pts: Map<string, number>, scoringOn: boolean, me?: string, mode: Mode = 'live', showTeams = false) {
  const all: Record<string, Squad> = (await kv.hgetall(squadsKey(mode))) || {}
  const names = await fanNames()
  const rows = Object.entries(all)
    .map(([phone, s]) => ({ phone, name: names[phone] || 'Fan', points: scoringOn ? squadPoints(s, pts) : 0, squad: s }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
  let rank = 0
  let prev: number | null = null
  const ranked = rows.map((r, i) => {
    if (r.points !== prev) rank = i + 1
    prev = r.points
    return { ...r, rank }
  })
  const mine = me ? ranked.find((r) => r.phone === me) : undefined
  return {
    scoring: scoringOn,
    teams: ranked.length,
    // Never send the phone number: savedAt is what tells two rows apart.
    top: (showTeams ? ranked : scoringOn ? ranked.slice(0, 25) : []).map(({ phone, rank, name, points, squad }) => ({
      id: `${squad.savedAt}|${name}`,
      rank,
      name,
      points,
      me: phone === me,
      squad: showTeams ? { players: squad.players, captain: squad.captain, vice: squad.vice } : null,
    })),
    me: mine ? { rank: mine.rank, points: mine.points } : null,
  }
}

/** Admin: everyone who saved a fantasy team, with captain, vice-captain, points and rank. */
export async function participants(req: Request) {
  const [all, names, players] = await Promise.all([
    kv.hgetall(SQUADS) as Promise<Record<string, Squad> | null>,
    fanNames(),
    pool(req),
  ])
  const live = await liveStore()
  const sc = await scoring(req, players, live)
  const pts = new Map<string, number>()
  for (const [k, list] of sc.perPlayer) pts.set(k, list.reduce((a, x) => a + x.points, 0))
  const nameOf = new Map(players.map((p) => [p.key, p.name]))
  const rows = Object.entries(all || {})
    .map(([phone, s]) => ({
      phone,
      name: names[phone] || 'Fan',
      savedAt: s.savedAt || null,
      captain: nameOf.get(s.captain) || s.captain,
      vice: nameOf.get(s.vice) || s.vice,
      team: s.players.map((k) => nameOf.get(k) || k),
      points: sc.scoring ? squadPoints(s, pts) : 0,
    }))
    .sort((a, b) => b.points - a.points || String(b.savedAt).localeCompare(String(a.savedAt)))
  let rank = 0
  let prev: number | null = null
  return { scoring: sc.scoring, rows: rows.map((r, i) => ((rank = r.points !== prev ? i + 1 : rank), (prev = r.points), { ...r, rank })) }
}
