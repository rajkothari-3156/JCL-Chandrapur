// Crowd prediction game: when a player comes up, fans have a short window to guess the buying team
// and the price. Rounds are scored the moment the auctioneer records the sale.

import { kv } from '@/lib/kv'
import { fanNames } from '@/lib/fans'
import { bulkCounts, MIN_TO_QUALIFY } from '@/lib/bulkPredictions'
import { cached } from '@/lib/cache'

export const WINDOW_MS = 75_000
const LEADERBOARD = 'pred:leaderboard:v1' // hash phone -> total points
const RESULTS = 'pred:results:v1' // hash roundId -> RoundResult
const BY_PLAYER = 'pred:byPlayer:v1' // hash player key -> last scored roundId (for undo)
const LAST = 'pred:last:v1' // the most recently scored roundId
const roundKey = (id: string) => `pred:round:v1:${id}` // hash phone -> Prediction

export type Prediction = { team: string; price: number; at: string; name?: string }
export type RoundResult = {
  roundId: string
  player: string
  team: string
  price: number
  at: string
  count: number
  scores: Record<string, number>
  crowd: { teams: Array<{ team: string; pct: number }>; avgPrice: number | null; rightTeam: number }
  top: Array<{ name: string; points: number; team: string; price: number }>
}

const norm = (s: any) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()
export const roundIdFor = (pick: { fullName: string; time: string } | null | undefined) => (pick ? `${norm(pick.fullName)}|${pick.time}` : null)

export function roundWindow(pick: { time: string }) {
  const opens = new Date(pick.time).getTime()
  return { opensAt: opens, closesAt: opens + WINDOW_MS }
}

/** Team right = 50. Price: up to 50, falling off linearly to 0 at 100% error; dead-on (±5%) earns +20. */
export function scorePrediction(p: Prediction, team: string, price: number) {
  const teamPts = norm(p.team) === norm(team) ? 50 : 0
  const err = Math.abs(p.price - price) / Math.max(price, 200)
  const pricePts = Math.round(50 * Math.max(0, 1 - err))
  const bonus = err <= 0.05 ? 20 : 0
  return teamPts + pricePts + bonus
}

export async function savePrediction(roundId: string, phone: string, pred: Prediction) {
  await kv.hset(roundKey(roundId), phone, pred)
}

export async function getPredictions(roundId: string): Promise<Record<string, Prediction>> {
  return kv.hgetall(roundKey(roundId))
}

/** Same, but shared for a moment across the many phones polling the live round. */
export const getPredictionsCached = (roundId: string) => cached(`preds:${roundId}`, 2000, () => getPredictions(roundId))

export function crowdSummary(preds: Prediction[], team?: string) {
  const counts = new Map<string, number>()
  for (const p of preds) counts.set(p.team, (counts.get(p.team) || 0) + 1)
  const n = preds.length || 1
  return {
    teams: [...counts.entries()].map(([t, c]) => ({ team: t, pct: Math.round((100 * c) / n) })).sort((a, b) => b.pct - a.pct),
    avgPrice: preds.length ? Math.round(preds.reduce((a, p) => a + p.price, 0) / preds.length / 10) * 10 : null,
    rightTeam: team ? preds.filter((p) => norm(p.team) === norm(team)).length : 0,
  }
}

/** Called from the auction "sell" action, before the current pick is cleared. Never throws. */
export async function scoreRound(pick: { fullName: string; time: string } | null, soldName: string, team: string, price: number) {
  try {
    if (!pick || norm(pick.fullName) !== norm(soldName)) return
    const roundId = roundIdFor(pick)!
    if (await kv.hget(RESULTS, roundId)) return // already scored
    const preds = await getPredictions(roundId)
    const names = await fanNames()
    const scores: Record<string, number> = {}
    for (const [phone, p] of Object.entries(preds)) {
      const pts = scorePrediction(p, team, price)
      scores[phone] = pts
      if (pts) await kv.hincrby(LEADERBOARD, phone, pts)
    }
    const top = Object.entries(scores)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([phone, pts]) => ({ name: names[phone] || 'Fan', points: pts, team: preds[phone].team, price: preds[phone].price }))
    const result: RoundResult = {
      roundId,
      player: pick.fullName,
      team,
      price,
      at: new Date().toISOString(),
      count: Object.keys(preds).length,
      scores,
      crowd: crowdSummary(Object.values(preds), team),
      top,
    }
    await kv.hset(RESULTS, roundId, result)
    await kv.hset(BY_PLAYER, norm(soldName), roundId)
    await kv.set(LAST, roundId)
  } catch (e) {
    console.error('[predictions] scoring failed', e)
  }
}

/** Called from "unsell": takes back the points awarded for that sale. Never throws. */
export async function unscoreRound(soldName: string) {
  try {
    const roundId = await kv.hget(BY_PLAYER, norm(soldName))
    if (!roundId) return
    const result: RoundResult | null = await kv.hget(RESULTS, roundId)
    if (!result) return
    for (const [phone, pts] of Object.entries(result.scores)) if (pts) await kv.hincrby(LEADERBOARD, phone, -pts)
    await kv.hdel(RESULTS, roundId)
    await kv.hdel(BY_PLAYER, norm(soldName))
    if ((await kv.get(LAST)) === roundId) await kv.set(LAST, null)
  } catch (e) {
    console.error('[predictions] unscoring failed', e)
  }
}

export async function lastResult(): Promise<RoundResult | null> {
  return cached('lastResult', 2000, async () => {
    const id = await kv.get(LAST)
    return id ? kv.hget(RESULTS, id) : null
  })
}

/** Only fans with at least MIN_TO_QUALIFY pre-auction price predictions are ranked. */
export async function leaderboard(limit = 10, me?: string) {
  const [totals, names, counts] = await cached('leaderboard', 5000, () => Promise.all([kv.hgetall(LEADERBOARD), fanNames(), bulkCounts()]))
  const all = Object.entries(totals)
    .map(([phone, pts]) => ({ phone, name: names[phone] || 'Fan', points: Number(pts) || 0 }))
    .filter((r) => r.points > 0)
  const rows = all.filter((r) => (counts[r.phone] || 0) >= MIN_TO_QUALIFY).sort((a, b) => b.points - a.points)
  const predicted = me ? counts[me] || 0 : 0
  const mine = me ? rows.findIndex((r) => r.phone === me) : -1
  return {
    top: rows.slice(0, limit).map(({ name, points }, i) => ({ rank: i + 1, name, points })),
    me: me
      ? {
          rank: mine >= 0 ? mine + 1 : null,
          points: Number(totals[me]) || 0,
          qualified: predicted >= MIN_TO_QUALIFY,
          predicted,
          needed: MIN_TO_QUALIFY,
        }
      : null,
    players: rows.length,
    minToQualify: MIN_TO_QUALIFY,
  }
}

async function clearHash(key: string) {
  for (const field of Object.keys((await kv.hgetall(key)) || {})) await kv.hdel(key, field)
}

/**
 * Wipe the live "Call the bid" game for an auction restart: every round's calls, results,
 * the leaderboard and the pre-auction price scores. Fans' pre-auction price lists stay.
 */
export async function resetPlay(currentPick?: { fullName: string; time: string } | null) {
  const results: Record<string, RoundResult> = (await kv.hgetall(RESULTS)) || {}
  const rounds = new Set(Object.keys(results))
  const live = roundIdFor(currentPick)
  if (live) rounds.add(live)
  for (const id of Array.from(rounds)) await clearHash(roundKey(id))
  await clearHash(RESULTS)
  await clearHash(BY_PLAYER)
  await clearHash(LEADERBOARD)
  await clearHash('pred:bulkScores:v1')
  await kv.set(LAST, null)
}
