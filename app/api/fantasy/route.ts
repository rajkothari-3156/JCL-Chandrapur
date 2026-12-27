import { NextResponse } from 'next/server'
import { currentFan } from '@/lib/fans'
import { kv } from '@/lib/kv'
import { SCORING } from '@/lib/cricheroes'
import { getSquad, leaderboard, lockTime, Mode, pool, refreshLive, RULES, saveSquad, scoring, SLOTS, validate } from '@/lib/fantasy'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Picking opens when the auction begins (first set drawn or first player up). */
const auctionStarted = async () => {
  const s: any = (await kv.get('auction:state:v1')) || {}
  return Boolean(s.startedAt || s.currentSet)
}

/** ?test=1 is the practice copy (/fantasy/test): always open, never locks, separate squads. */
const modeOf = (req: Request): Mode => (new URL(req.url).searchParams.get('test') ? 'test' : 'live')

async function status(live: Awaited<ReturnType<typeof refreshLive>>, mode: Mode) {
  if (mode === 'test') return { lockAt: null, locked: false }
  const t = lockTime()
  return { lockAt: t, locked: t !== null && Date.now() >= t }
}

export async function GET(req: Request) {
  const fan = await currentFan(req)
  const mode = modeOf(req)
  const open = mode === 'test' || (await auctionStarted())
  const live = await refreshLive(false, mode).catch(() => null)
  const base = { rules: RULES, slots: SLOTS, scoringRules: SCORING, open }
  if (!open || !live) return NextResponse.json({ ...base, lockAt: lockTime(), locked: false, players: [], squad: null, matches: [], leaderboard: null })
  const players = await pool(req, mode)
  const sc = await scoring(req, players, live)
  const pts = new Map<string, number>()
  for (const [k, list] of sc.perPlayer) pts.set(k, list.reduce((a, x) => a + x.points, 0))
  for (const p of players) {
    p.points = sc.scoring ? pts.get(p.key) || 0 : null
    if (sc.scoring) p.games = sc.perPlayer.get(p.key) || []
  }
  const matches = Object.values(live.matches)
    .filter((m) => m.status === 'live' || m.status === 'past')
    .map((m) => ({ id: m.id, title: m.title, status: m.status, summary: m.summary }))
  const lock = await status(live, mode)
  return NextResponse.json({
    ...base,
    ...lock,
    test: mode === 'test',
    // Practice page only: why CricHeroes points are missing, if they are.
    ...(mode === 'test' ? { liveError: live.error || Object.values(live.matches).find((m) => m.error)?.error || null } : {}),
    players,
    squad: fan ? await getSquad(fan.phone, mode) : null,
    matches,
    leaderboard: await leaderboard(pts, sc.scoring, fan?.phone, mode, lock.locked || mode === 'test'),
  })
}

export async function POST(req: Request) {
  const fan = await currentFan(req)
  if (!fan) return NextResponse.json({ error: 'Log in first' }, { status: 401 })
  const mode = modeOf(req)
  if (mode === 'live' && !(await auctionStarted())) return NextResponse.json({ error: 'Fantasy opens when the auction begins' }, { status: 423 })
  if ((await status(await refreshLive(false, mode).catch(() => ({ matches: {} } as any)), mode)).locked)
    return NextResponse.json({ error: 'Teams are locked — the tournament has started' }, { status: 423 })
  const body = await req.json().catch(() => ({}))
  const out = validate(body, await pool(req, mode))
  if ('error' in out) return NextResponse.json({ error: out.error }, { status: 400 })
  await saveSquad(fan.phone, out, mode)
  return NextResponse.json({ ok: true, squad: out })
}
