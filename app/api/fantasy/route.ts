import { NextResponse } from 'next/server'
import { currentFan } from '@/lib/fans'
import { kv } from '@/lib/kv'
import { getSquad, isLocked, leaderboard, lockTime, pool, RULES, saveSquad, validate } from '@/lib/fantasy'

/** Fantasy opens once the desk marks the auction finished. */
const auctionFinished = async () => Boolean(((await kv.get('auction:state:v1')) as any)?.finishedAt)

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const fan = await currentFan(req)
  const players = await pool(req)
  return NextResponse.json({
    rules: RULES,
    lockAt: lockTime(),
    locked: isLocked(),
    opensAfterAuction: !(await auctionFinished()),
    players,
    squad: fan ? await getSquad(fan.phone) : null,
    leaderboard: await leaderboard(players, fan?.phone),
  })
}

export async function POST(req: Request) {
  const fan = await currentFan(req)
  if (!fan) return NextResponse.json({ error: 'Log in first' }, { status: 401 })
  if (!(await auctionFinished())) return NextResponse.json({ error: 'Fantasy opens after the auction' }, { status: 423 })
  if (isLocked()) return NextResponse.json({ error: 'Teams are locked — the tournament has started' }, { status: 423 })
  const body = await req.json().catch(() => ({}))
  const out = validate(body, await pool(req))
  if ('error' in out) return NextResponse.json({ error: out.error }, { status: 400 })
  await saveSquad(fan.phone, out)
  return NextResponse.json({ ok: true, squad: out })
}
