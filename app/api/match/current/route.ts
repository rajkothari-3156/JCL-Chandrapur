import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { kv } from '@/lib/kv'
import { withCurrentTeamNames } from '@/lib/teamRenames'
import { EMPTY_DAY, MATCHES, MatchDay, completeMatch, showMatch, teamsOf, tossLine } from '@/lib/matchDay'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const KEY = 'jcl:match_day'
const read = async (key: string) => {
  const raw = await kv.get(key)
  return typeof raw === 'string' ? JSON.parse(raw) : raw
}

async function view(day: MatchDay) {
  const schedule: any = await withCurrentTeamNames((await read('jcl:group_stage_schedule')) || {})
  const byNumber = Object.fromEntries(Object.entries(schedule.teamNumbers || {}).map(([name, n]) => [String(n), name]))
  const match = MATCHES.find((m) => m.n === day.current) || MATCHES[0]
  const teams = teamsOf(match, day, byNumber)
  return { ...day, byNumber, title: match.title, ...teams, toss: tossLine(day.tosses[match.n], teams) }
}

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

/** What is on now. The OBS overlay reads this every few seconds, so its link never has to change. */
export async function GET() {
  try {
    return json(await view({ ...EMPTY_DAY, ...(await read(KEY)) }))
  } catch (e: any) {
    return json({ error: e.message }, 500)
  }
}

export async function POST(req: NextRequest) {
  const denied = requireAdmin(req)
  if (denied) return denied
  try {
    const body = await req.json().catch(() => ({}))
    const n = Number(body?.n)
    if (!MATCHES.some((m) => m.n === n)) return json({ error: 'Unknown match' }, 400)
    let day: MatchDay = { ...EMPTY_DAY, ...(await read(KEY)) }
    if (body.action === 'complete') day = completeMatch(day, n)
    else if (body.action === 'show') day = showMatch(day, n)
    else if (body.action === 'teams') {
      const clean = (v: unknown) => String(v ?? '').slice(0, 60)
      day = { ...day, picked: { ...day.picked, [n]: { a: clean(body.a), b: clean(body.b) } } }
    } else if (body.action === 'toss') {
      const choice = body.choice === 'bat' || body.choice === 'bowl' ? body.choice : ''
      day = { ...day, tosses: { ...day.tosses, [n]: { winner: String(body.winner ?? '').slice(0, 60), choice, show: body.show === true } } }
    } else return json({ error: 'Unknown action' }, 400)
    await kv.set(KEY, JSON.stringify(day))
    return json(await view(day))
  } catch (e: any) {
    return json({ error: e.message }, 500)
  }
}
