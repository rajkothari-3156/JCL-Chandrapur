import { NextResponse } from 'next/server'
import { currentFan } from '@/lib/fans'
import { kv } from '@/lib/kv'
import { SCORING } from '@/lib/cricheroes'
import { getSquad, leaderboard, lockTime, matchStarted, pool, refreshLive, RULES, saveSquad, scoring, SLOTS, validate } from '@/lib/fantasy'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Picking opens when the auction begins (first set drawn or first player up). */
const auctionStarted = async () => {
  const s: any = (await kv.get('auction:state:v1')) || {}
  return Boolean(s.startedAt || s.currentSet)
}

async function status(live: Awaited<ReturnType<typeof refreshLive>>) {
  const t = lockTime()
  return { lockAt: t, locked: (t !== null && Date.now() >= t) || matchStarted(live) }
}

export async function GET(req: Request) {
  const fan = await currentFan(req)
  const open = await auctionStarted()
  const live = await refreshLive().catch(() => null)
  const base = { rules: RULES, slots: SLOTS, scoringRules: SCORING, open }
  if (!open || !live) return NextResponse.json({ ...base, lockAt: lockTime(), locked: false, players: [], squad: null, matches: [], leaderboard: null })
  const players = await pool(req)
  const sc = await scoring(req, players, live)
  const pts = new Map<string, number>()
  for (const [k, list] of sc.perPlayer) pts.set(k, list.reduce((a, x) => a + x.points, 0))
  for (const p of players) p.points = sc.scoring ? pts.get(p.key) || 0 : null
  const matches = Object.values(live.matches)
    .filter((m) => m.status === 'live' || m.status === 'past')
    .map((m) => ({ id: m.id, title: m.title, status: m.status, summary: m.summary }))
  return NextResponse.json({
    ...base,
    ...(await status(live)),
    players,
    squad: fan ? await getSquad(fan.phone) : null,
    matches,
    leaderboard: await leaderboard(pts, sc.scoring, fan?.phone),
  })
}

export async function POST(req: Request) {
  const fan = await currentFan(req)
  if (!fan) return NextResponse.json({ error: 'Log in first' }, { status: 401 })
  if (!(await auctionStarted())) return NextResponse.json({ error: 'Fantasy opens when the auction begins' }, { status: 423 })
  if ((await status(await refreshLive().catch(() => ({ matches: {} } as any)))).locked)
    return NextResponse.json({ error: 'Teams are locked — the tournament has started' }, { status: 423 })
  const body = await req.json().catch(() => ({}))
  const out = validate(body, await pool(req))
  if ('error' in out) return NextResponse.json({ error: out.error }, { status: 400 })
  await saveSquad(fan.phone, out)
  return NextResponse.json({ ok: true, squad: out })
}
