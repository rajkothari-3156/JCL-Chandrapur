import { NextResponse } from 'next/server'
import { currentFan } from '@/lib/fans'
import { getSquad, isLocked, leaderboard, lockTime, pool, RULES, saveSquad, validate } from '@/lib/fantasy'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const fan = await currentFan(req)
  const players = await pool(req)
  return NextResponse.json({
    rules: RULES,
    lockAt: lockTime(),
    locked: isLocked(),
    players,
    squad: fan ? await getSquad(fan.phone) : null,
    leaderboard: await leaderboard(players, fan?.phone),
  })
}

export async function POST(req: Request) {
  const fan = await currentFan(req)
  if (!fan) return NextResponse.json({ error: 'Log in first' }, { status: 401 })
  if (isLocked()) return NextResponse.json({ error: 'Teams are locked — the tournament has started' }, { status: 423 })
  const body = await req.json().catch(() => ({}))
  const out = validate(body, await pool(req))
  if ('error' in out) return NextResponse.json({ error: out.error }, { status: 400 })
  await saveSquad(fan.phone, out)
  return NextResponse.json({ ok: true, squad: out })
}
