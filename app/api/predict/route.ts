import { OPENING_BID, snapPrice } from '@/lib/auctionRules'
import { NextResponse } from 'next/server'
import { kv } from '@/lib/kv'
import { cached } from '@/lib/cache'
import { currentFan } from '@/lib/fans'
import { getPredictions, getPredictionsCached, lastResult, leaderboard, roundIdFor, roundWindow, savePrediction } from '@/lib/predictions'
import { getProfiles } from '@/lib/profilesServer'
import { normName } from '@/lib/playerProfiles'
import { ageIndex, teamSummary } from '@/lib/auctionRules'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function roundInfo(req: Request) {
  const state = (await cached('auctionState', 1500, () => kv.get('auction:state:v1'))) || {}
  const pick = state.currentPick as { fullName: string; time: string } | null
  // same money rules as the auction desk (base-player fees included)
  const ageOf = ageIndex(await getProfiles(req).catch(() => []))
  const teams = Object.keys(state.teams || {}).map((name) => {
    const sm = teamSummary(state, name, ageOf)
    return { name, remaining: sm.remaining, maxBid: sm.maxBid, slotsLeft: sm.slotsLeft }
  })
  if (!pick || state.sold?.[String(pick.fullName).toLowerCase().replace(/\s+/g, ' ').trim()]) return { round: null, teams, state }
  const { opensAt, closesAt } = roundWindow(pick)
  let profile: any = null
  try {
    const p = (await getProfiles(req)).find((x) => x.key === normName(pick.fullName))
    if (p) profile = { fullName: p.fullName, age: p.age, role: p.role, isNew: p.isNew, career: p.career, lastAuction: p.lastAuction } // fair price revealed only after the sale
  } catch {}
  return { round: { id: roundIdFor(pick)!, player: pick.fullName, opensAt, closesAt, profile }, teams, state }
}

export async function GET(req: Request) {
  const fan = await currentFan(req)
  const { round, teams, state } = await roundInfo(req)
  const preds = round ? await getPredictionsCached(round.id) : {}
  const last = await lastResult()
  const lastFair = last ? (await getProfiles(req).catch(() => [])).find((p) => p.key === normName(last.player))?.fairPrice ?? null : null
  const board = await leaderboard(10, fan?.phone)
  return NextResponse.json({
    now: Date.now(),
    round: round ? { ...round, count: Object.keys(preds).length } : null,
    teams,
    mine: fan && round ? preds[fan.phone] || null : null,
    last: last
      ? { player: last.player, team: last.team, price: last.price, fairPrice: lastFair, crowd: last.crowd, count: last.count, mine: fan ? last.scores[fan.phone] ?? null : null }
      : null,
    leaderboard: board,
    auction: { started: Boolean(state.startedAt || state.currentSet), finished: Boolean(state.finishedAt) },
  })
}

export async function POST(req: Request) {
  const fan = await currentFan(req)
  if (!fan) return NextResponse.json({ error: 'Log in to predict' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  const { round, teams } = await roundInfo(req)
  if (!round || round.id !== body?.roundId) return NextResponse.json({ error: 'This player is no longer up' }, { status: 409 })
  if (Date.now() > round.closesAt) return NextResponse.json({ error: 'Predictions are closed for this player' }, { status: 409 })
  const team = teams.find((t) => t.name === body?.team)
  const price = snapPrice(Number(body?.price)) // 50, then steps of 100
  if (!team) return NextResponse.json({ error: 'Pick a team' }, { status: 400 })
  if (!Number.isFinite(price) || price < OPENING_BID || price > 20000) return NextResponse.json({ error: 'Enter a price between 50 and 20000' }, { status: 400 })
  await savePrediction(round.id, fan.phone, { team: team.name, price, at: new Date().toISOString(), name: fan.name })
  return NextResponse.json({ ok: true })
}
