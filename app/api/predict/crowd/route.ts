import { NextResponse } from 'next/server'
import { kv } from '@/lib/kv'
import { crowdSummary, getPredictions, lastResult, leaderboard, roundIdFor, roundWindow } from '@/lib/predictions'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Big-screen feed. The crowd's split is only revealed once predictions close, so nobody can copy it.
export async function GET() {
  const state = (await kv.get('auction:state:v1')) || {}
  const pick = state.currentPick as { fullName: string; time: string } | null
  let round = null
  if (pick) {
    const id = roundIdFor(pick)!
    const preds = Object.values(await getPredictions(id))
    const { closesAt } = roundWindow(pick)
    const closed = Date.now() > closesAt
    round = { player: pick.fullName, closesAt, closed, count: preds.length, crowd: closed ? crowdSummary(preds) : null }
  }
  return NextResponse.json({ now: Date.now(), round, last: await lastResult(), leaderboard: await leaderboard(10) })
}
