// Price predictions: fans enter a price (steps of 100) and optionally the buying team for as many
// players as they like, before and during the auction. A player's call can be changed until that
// player goes under the hammer. During the auction the desk draws sets of 10 and fans call the whole
// set at once. Each player's predictions are scored the moment that player is sold, into the same
// leaderboard as live calls.

import { kv } from '@/lib/kv'
import { normKey, OPENING_BID, snapPrice } from '@/lib/auctionRules'
import { cached } from '@/lib/cache'

const BULK = 'pred:bulk:v1' // hash phone -> BulkEntry
const SCORES = 'pred:bulkScores:v1' // hash player key -> { [phone]: points } (for undo / results)
const LEADERBOARD = 'pred:leaderboard:v1' // shared with live calls

export const MIN_PRICE = OPENING_BID
export const MAX_PRICE = 10000
export const STEP = 100
/** A fan must predict at least this many players to appear on the leaderboard. */
export const MIN_TO_QUALIFY = 30
/** Points for naming the team that buys the player. */
export const TEAM_POINTS = 50

export type BulkEntry = { prices: Record<string, number>; teams?: Record<string, string>; at: string; name?: string }

/** Up to 50 points, falling off linearly to 0 at 100% error; within ±5% earns +20. */
export function scorePrice(guess: number, price: number) {
  const err = Math.abs(guess - price) / Math.max(price, 200)
  return Math.round(50 * Math.max(0, 1 - err)) + (err <= 0.05 ? 20 : 0)
}

/** Keeps only valid prices (multiples of 100 within range) for players in the pool. */
export function cleanPrices(input: any, pool: Set<string>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(input && typeof input === 'object' ? input : {})) {
    const key = normKey(k)
    const n = snapPrice(Number(v))
    if (pool.has(key) && Number.isFinite(n) && n >= MIN_PRICE && n <= MAX_PRICE) out[key] = n
  }
  return out
}

/** Keeps only team calls for players in the pool, naming a real team. */
export function cleanTeams(input: any, pool: Set<string>, teams: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  const byLower = new Map(teams.map((t) => [t.toLowerCase(), t]))
  for (const [k, v] of Object.entries(input && typeof input === 'object' ? input : {})) {
    const key = normKey(k)
    const team = byLower.get(String(v || '').trim().toLowerCase())
    if (pool.has(key) && team) out[key] = team
  }
  return out
}

export async function getBulk(phone: string): Promise<BulkEntry | null> {
  return kv.hget(BULK, phone)
}

export async function saveBulk(phone: string, entry: BulkEntry) {
  await kv.hset(BULK, phone, entry)
}

export async function bulkCount() {
  return Object.keys(await kv.hgetall(BULK)).length
}

/** phone -> how many players that fan has predicted */
export async function bulkCounts(): Promise<Record<string, number>> {
  const all: Record<string, BulkEntry> = await kv.hgetall(BULK)
  return Object.fromEntries(Object.entries(all).map(([phone, e]) => [phone, Object.keys(e?.prices || {}).length]))
}

export async function bulkScoresFor(phone: string): Promise<Record<string, number>> {
  const all = await cached('bulkScores', 5000, () => kv.hgetall(SCORES))
  const out: Record<string, number> = {}
  for (const [player, scores] of Object.entries(all)) if (scores && phone in scores) out[player] = Number(scores[phone]) || 0
  return out
}

/** Called after a sale is recorded. Never throws. */
export async function scoreBulk(soldName: string, price: number, team?: string) {
  try {
    const key = normKey(soldName)
    if (await kv.hget(SCORES, key)) return // already scored
    const all: Record<string, BulkEntry> = await kv.hgetall(BULK)
    const scores: Record<string, number> = {}
    for (const [phone, e] of Object.entries(all)) {
      const guess = e?.prices?.[key]
      const teamCall = e?.teams?.[key]
      if (!guess && !teamCall) continue
      scores[phone] = (guess ? scorePrice(guess, price) : 0) + (teamCall && team && teamCall.toLowerCase() === team.toLowerCase() ? TEAM_POINTS : 0)
      if (scores[phone]) await kv.hincrby(LEADERBOARD, phone, scores[phone])
    }
    await kv.hset(SCORES, key, scores)
  } catch (e) {
    console.error('[bulkPredictions] scoring failed', e)
  }
}

/** Called when a sale is undone or its price is edited. Never throws. */
export async function unscoreBulk(soldName: string) {
  try {
    const key = normKey(soldName)
    const scores: Record<string, number> | null = await kv.hget(SCORES, key)
    if (!scores) return
    for (const [phone, pts] of Object.entries(scores)) if (pts) await kv.hincrby(LEADERBOARD, phone, -pts)
    await kv.hdel(SCORES, key)
  } catch (e) {
    console.error('[bulkPredictions] unscoring failed', e)
  }
}
