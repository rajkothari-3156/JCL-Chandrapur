import { NextResponse } from 'next/server'
import { kv } from '@/lib/kv'
import { cached } from '@/lib/cache'
import { currentFan } from '@/lib/fans'
import { getProfiles } from '@/lib/profilesServer'
import { normKey } from '@/lib/auctionRules'
import { bulkCount, bulkScoresFor, cleanPrices, cleanTeams, getBulk, MIN_TO_QUALIFY, saveBulk, TEAM_POINTS } from '@/lib/bulkPredictions'

const driveThumb = (url: string | null) => {
  const id = url?.match(/drive\.google\.com\/file\/d\/([^/]+)/)?.[1] || url?.match(/[?&]id=([^&]+)/)?.[1]
  return id ? `https://drive.google.com/thumbnail?id=${id}&sz=w400` : url || null
}

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Everyone who will go under the hammer: registered players minus base players and withdrawn players. */
async function pool(req: Request, fresh = false) {
  const readState = () => kv.get('auction:state:v1')
  const [profiles, state] = await Promise.all([getProfiles(req), fresh ? readState() : cached('auctionState', 1500, readState)])
  const base = new Set(Object.values(state?.retentions || {}).flatMap((rs: any) => (rs || []).map((r: any) => normKey(r.fullName))))
  for (const w of state?.withdrawn || []) base.add(normKey(w.fullName))
  const players = profiles.filter((p) => !base.has(normKey(p.fullName)))
  const s = state || {}
  // A player's call locks once they are sold or on the block (so nobody can copy the live bidding).
  const onBlock = s.currentPick ? normKey(s.currentPick.fullName) : null
  // Once the auction has started, only players in the current set (not yet up) can be called.
  const setOpen = new Set<string>(
    (s.currentSet?.players || []).map(normKey).filter((k: string) => !(s.currentSet?.done || []).some((d: string) => normKey(d) === k)),
  )
  const isLocked = (key: string) => Boolean(s.sold?.[key]) || key === onBlock || (Boolean(s.startedAt || s.currentSet) && !setOpen.has(key))
  return { players, state: s, onBlock, isLocked }
}

/** The set being auctioned now, as player keys, with what has happened to each. */
function setInfo(state: any, onBlock: string | null) {
  const set = state.currentSet
  if (!set) return null
  const done = new Set<string>((set.done || []).map(normKey))
  return {
    no: set.no,
    players: (set.players || []).map((n: string) => {
      const key = normKey(n)
      return { key, status: state.sold?.[key] ? 'sold' : key === onBlock ? 'up' : done.has(key) ? 'unsold' : 'open' }
    }),
  }
}

export async function GET(req: Request) {
  const fan = await currentFan(req)
  const { players, state, onBlock, isLocked } = await pool(req)
  const [mine, scores, fans] = await Promise.all([fan ? getBulk(fan.phone) : null, fan ? bulkScoresFor(fan.phone) : ({} as Record<string, number>), cached('bulkCount', 10_000, bulkCount)])
  return NextResponse.json({
    locked: Boolean(state.predictionsClosed),
    started: Boolean(state.startedAt || state.currentSet),
    minToQualify: MIN_TO_QUALIFY,
    teamPoints: TEAM_POINTS,
    teams: Object.keys(state.teams || {}),
    set: setInfo(state, onBlock),
    fans,
    savedAt: mine?.at || null,
    players: players
      .map((p) => {
        const key = normKey(p.fullName)
        const sale = state.sold?.[key]
        return {
          key,
          name: p.fullName,
          age: p.age,
          role: p.role,
          photoUrl: driveThumb(p.photoUrl),
          seasons: p.seasons.map((s) => ({
            year: s.year,
            team: s.team,
            matches: s.matches,
            runs: s.runs,
            highest: s.highest,
            strikeRate: s.strikeRate,
            sixes: s.sixes,
            wickets: s.wickets,
            overs: s.overs,
            economy: s.economy,
            catches: s.catches,
          })),
          lastAuction: p.lastAuction,
          runs: p.career.runs,
          wickets: p.career.wickets,
          isNew: p.isNew,
          sold: sale ? { team: sale.team, price: sale.points } : null,
          mine: mine?.prices?.[key] ?? null,
          myTeam: mine?.teams?.[key] ?? null,
          locked: isLocked(key),
          onBlock: key === onBlock,
          points: key in scores ? scores[key] : null,
        }
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
  })
}

export async function POST(req: Request) {
  const fan = await currentFan(req)
  if (!fan) return NextResponse.json({ error: 'Log in to save predictions' }, { status: 401 })
  const { players, state, isLocked } = await pool(req, true) // fresh: a call must lock the instant its player goes up
  if (state.predictionsClosed) return NextResponse.json({ error: 'Predictions are closed' }, { status: 409 })
  const body = await req.json().catch(() => ({}))
  // The client sends its whole list. Calls for sold / on-the-block players can't change: keep what was saved.
  const open = new Set(players.map((p) => normKey(p.fullName)).filter((k) => !isLocked(k)))
  const prev = await getBulk(fan.phone)
  const keepLocked = <T,>(old: Record<string, T> | undefined, next: Record<string, T>) => {
    const out: Record<string, T> = {}
    for (const [k, v] of Object.entries(old || {})) if (!open.has(k)) out[k] = v
    return { ...out, ...next }
  }
  const prices = keepLocked(prev?.prices, cleanPrices(body?.prices, open))
  const teams =
    body?.teams && typeof body.teams === 'object' ? keepLocked(prev?.teams, cleanTeams(body.teams, open, Object.keys(state.teams || {}))) : prev?.teams || {}
  await saveBulk(fan.phone, { prices, teams, at: new Date().toISOString(), name: fan.name })
  const skipped = Object.keys(body?.prices || {}).filter((k) => isLocked(normKey(k)) && body.prices[k] !== prev?.prices?.[normKey(k)]).length
  return NextResponse.json({ ok: true, saved: Object.keys(prices).length, skipped })
}
