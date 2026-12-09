// JCL Fantasy: fans pick a season-long squad of 11 within a credit budget, with a captain (2x) and
// vice-captain (1.5x). Points come from the 2026 CricHeroes MVP leaderboard once it's dropped into
// public/data as `${FANTASY_TOURNAMENT_ID}_mvp_leaderboard.csv`.
//
// Settings (Vercel env vars):
//   FANTASY_LOCK_AT        ISO time when squads lock, e.g. 2026-12-25T08:00:00+05:30 (unset = always open)
//   FANTASY_TOURNAMENT_ID  CricHeroes tournament id for 2026 (unset = no points yet)

import Papa from 'papaparse'
import { kv } from '@/lib/kv'
import { fanNames } from '@/lib/fans'
import { getProfiles } from '@/lib/profilesServer'
import { normName, teamRosters, PlayerProfile } from '@/lib/playerProfiles'

const SQUADS = 'fantasy:squads:v1' // hash phone -> Squad

export const RULES = { size: 11, budget: 100, maxPerTeam: 7, minCredit: 6, maxCredit: 11 } as const

export type Squad = { players: string[]; captain: string; vice: string; savedAt: string }
export type PoolPlayer = {
  key: string
  name: string
  role: string | null
  team: string | null
  credits: number
  photoUrl: string | null
  points: number | null
}

export function lockTime(): number | null {
  const t = Date.parse(process.env.FANTASY_LOCK_AT || '')
  return Number.isFinite(t) ? t : null
}
export const isLocked = () => {
  const t = lockTime()
  return t !== null && Date.now() >= t
}

/** Credits 6–11 in half steps, by where the analyst's fair price ranks in the pool. */
function creditsFor(profiles: PlayerProfile[]) {
  const sorted = profiles.map((p) => p.fairPrice).sort((a, b) => a - b)
  const out = new Map<string, number>()
  for (const p of profiles) {
    const below = sorted.filter((v) => v < p.fairPrice).length
    const pct = sorted.length > 1 ? below / (sorted.length - 1) : 0.5
    const raw = RULES.minCredit + (RULES.maxCredit - RULES.minCredit) * pct
    out.set(p.key, Math.round(raw * 2) / 2)
  }
  return out
}

async function scorePoints(req: Request): Promise<Map<string, number> | null> {
  const id = process.env.FANTASY_TOURNAMENT_ID
  if (!id) return null
  const origin = new URL(req.url).origin
  const res = await fetch(`${origin}/data/${id}_mvp_leaderboard.csv`, { cache: 'no-store' }).catch(() => null)
  if (!res?.ok) return null
  const rows = Papa.parse<Record<string, string>>(await res.text(), { header: true, skipEmptyLines: true }).data
  let aliases: Record<string, unknown> = {}
  try {
    aliases = await (await fetch(`${origin}/data/player_aliases.json`, { cache: 'no-store' })).json()
  } catch {}
  const byName = new Map<string, number>()
  for (const r of rows) {
    const total = parseFloat(String(r.Total || '0'))
    if (r['Player Name'] && Number.isFinite(total)) byName.set(normName(r['Player Name']), Math.round(total * 10))
  }
  const aliasOf: Record<string, string[]> = {}
  for (const [k, v] of Object.entries(aliases)) if (Array.isArray(v)) aliasOf[normName(k)] = v.map(normName)
  // returns a lookup from profile key -> points
  const lookup = new Map<string, number>()
  const profiles = await getProfiles(req)
  for (const p of profiles) {
    for (const n of [p.key, ...(aliasOf[p.key] || [])]) {
      if (byName.has(n)) {
        lookup.set(p.key, byName.get(n)!)
        break
      }
    }
    if (!lookup.has(p.key)) lookup.set(p.key, 0)
  }
  return lookup
}

/** Everyone a fan can pick. Once the auction has started, only players on a team. */
export async function pool(req: Request): Promise<PoolPlayer[]> {
  const profiles = await getProfiles(req)
  const byKey = new Map(profiles.map((p) => [p.key, p]))
  const state = (await kv.get('auction:state:v1')) || {}
  const rosters = teamRosters(state, byKey)
  const teamOf = new Map<string, string>()
  for (const [team, list] of Object.entries(rosters)) for (const { profile } of list) teamOf.set(profile.key, team)
  const eligible = teamOf.size ? profiles.filter((p) => teamOf.has(p.key)) : profiles
  const credits = creditsFor(eligible)
  const points = await scorePoints(req)
  return eligible
    .map((p) => ({
      key: p.key,
      name: p.fullName,
      role: p.role,
      team: teamOf.get(p.key) || null,
      credits: credits.get(p.key) ?? RULES.minCredit,
      photoUrl: p.photoUrl,
      points: points ? points.get(p.key) ?? 0 : null,
    }))
    .sort((a, b) => b.credits - a.credits || a.name.localeCompare(b.name))
}

export function validate(body: any, players: PoolPlayer[]): Squad | { error: string } {
  const picks: string[] = Array.isArray(body?.players) ? Array.from(new Set(body.players.map(String))) : []
  const byKey = new Map(players.map((p) => [p.key, p]))
  if (picks.length !== RULES.size) return { error: `Pick exactly ${RULES.size} players` }
  if (picks.some((k) => !byKey.has(k))) return { error: 'One of your players is no longer available — please re-check your team' }
  const spent = picks.reduce((a, k) => a + byKey.get(k)!.credits, 0)
  if (spent > RULES.budget) return { error: `Your team costs ${spent} credits — the budget is ${RULES.budget}` }
  const perTeam: Record<string, number> = {}
  for (const k of picks) {
    const t = byKey.get(k)!.team
    if (t) perTeam[t] = (perTeam[t] || 0) + 1
  }
  const over = Object.entries(perTeam).find(([, n]) => n > RULES.maxPerTeam)
  if (over) return { error: `Max ${RULES.maxPerTeam} players from ${over[0]}` }
  const captain = String(body?.captain || '')
  const vice = String(body?.vice || '')
  if (!picks.includes(captain)) return { error: 'Choose a captain from your 11' }
  if (!picks.includes(vice)) return { error: 'Choose a vice-captain from your 11' }
  if (captain === vice) return { error: 'Captain and vice-captain must be different players' }
  return { players: picks, captain, vice, savedAt: new Date().toISOString() }
}

export const saveSquad = (phone: string, s: Squad) => kv.hset(SQUADS, phone, s)
export const getSquad = async (phone: string): Promise<Squad | null> => (await kv.hget(SQUADS, phone)) || null

export function squadPoints(s: Squad, players: PoolPlayer[]) {
  const pts = new Map(players.map((p) => [p.key, p.points ?? 0]))
  return Math.round(
    s.players.reduce((a, k) => a + (pts.get(k) || 0) * (k === s.captain ? 2 : k === s.vice ? 1.5 : 1), 0)
  )
}

export async function leaderboard(players: PoolPlayer[], me?: string) {
  const all: Record<string, Squad> = await kv.hgetall(SQUADS)
  const names = await fanNames()
  const scoring = players.some((p) => p.points !== null)
  const rows = Object.entries(all)
    .map(([phone, s]) => ({ phone, name: names[phone] || 'Fan', points: scoring ? squadPoints(s, players) : 0 }))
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
    scoring,
    teams: ranked.length,
    top: scoring ? ranked.slice(0, 25).map(({ rank, name, points }) => ({ rank, name, points })) : [],
    me: mine ? { rank: mine.rank, points: mine.points } : null,
  }
}
