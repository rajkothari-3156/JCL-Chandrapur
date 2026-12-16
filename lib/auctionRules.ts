// Auction money rules, shared by the server and every auction page so they all agree.
//
// Each team has a budget. Base players (retentions) cost a fixed fee by age slot. Every remaining
// squad slot must be fillable at the minimum bid, so the most a team can bid on one player is
//   remaining - minBid * (slotsLeft - 1)
// squadSize is the minimum squad. Once a team reaches it, it can keep buying with whatever is left.

export type AgeSlot = 'below35' | '35plus'
export type Retention = { fullName: string; time: string; category?: AgeSlot }
export type AuctionSettings = { squadSize: number; feeBelow35: number; fee35: number; minBid: number }

/** Every price (bids, predictions, fair prices) moves in steps of this. */
export const PRICE_STEP = 100
/** JCL 2026 rule: the first bid on any player is 50 (fewer unsold players); after that bids go 100, 200, … */
export const OPENING_BID = 50
export const isValidPrice = (p: number) => p === OPENING_BID || (p >= PRICE_STEP && p % PRICE_STEP === 0)
/** Nearest valid price (50, 100, 200, …). */
export const snapPrice = (n: number) => (n < (OPENING_BID + PRICE_STEP) / 2 ? OPENING_BID : Math.round(n / PRICE_STEP) * PRICE_STEP)
export const priceUp = (p: number) => (p < PRICE_STEP ? PRICE_STEP : p + PRICE_STEP)
export const priceDown = (p: number) => (p <= PRICE_STEP ? OPENING_BID : p - PRICE_STEP)

export const DEFAULT_SETTINGS: AuctionSettings = { squadSize: 11, feeBelow35: 2500, fee35: 1000, minBid: OPENING_BID }

export const settingsOf = (state: any): AuctionSettings => {
  const s = { ...DEFAULT_SETTINGS, ...(state?.settings || {}) }
  // Saved before the 50-point opening bid: the old 100 minimum becomes 50, which also halves the
  // amount each team keeps aside per empty slot.
  if (s.minBid === 100) s.minBid = OPENING_BID
  return s
}

export const normKey = (s: unknown) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim()

export const SLOT_LABEL: Record<AgeSlot, string> = { below35: 'Below 35', '35plus': '35+' }

/** Age lookup by registration name; null when the player isn't registered or has no age. */
export function ageIndex(regs: Array<{ fullName: string; age?: unknown }>) {
  const m = new Map<string, number>()
  for (const r of regs || []) {
    const n = typeof r.age === 'number' ? r.age : parseInt(String(r.age ?? ''), 10)
    if (Number.isFinite(n)) m.set(normKey(r.fullName), n)
  }
  return (name: string) => m.get(normKey(name)) ?? null
}

export function slotOf(r: Retention, ageOf: (n: string) => number | null): AgeSlot {
  if (r.category) return r.category
  const a = ageOf(r.fullName)
  return a !== null && a >= 35 ? '35plus' : 'below35'
}

export const feeFor = (slot: AgeSlot, s: AuctionSettings) => (slot === '35plus' ? s.fee35 : s.feeBelow35)

export type TeamSummary = {
  budget: number
  spent: number // auction purchases only
  baseFee: number // base players
  remaining: number
  count: number // auctioned players
  retained: number
  players: number // total squad so far
  slotsLeft: number
  maxBid: number
}

export function teamSummary(state: any, team: string, ageOf: (n: string) => number | null): TeamSummary {
  const s = settingsOf(state)
  const t = state?.teams?.[team] || { budget: 0, players: [] }
  const rets: Retention[] = state?.retentions?.[team] || []
  const spent = (t.players || []).reduce((a: number, p: any) => a + (Number(p.points) || 0), 0)
  const baseFee = rets.reduce((a, r) => a + feeFor(slotOf(r, ageOf), s), 0)
  const remaining = (Number(t.budget) || 0) - spent - baseFee
  const count = (t.players || []).length
  const players = count + rets.length
  const slotsLeft = Math.max(0, s.squadSize - players)
  const maxBid = Math.max(0, remaining - s.minBid * Math.max(0, slotsLeft - 1))
  return { budget: Number(t.budget) || 0, spent, baseFee, remaining, count, retained: rets.length, players, slotsLeft, maxBid }
}

export function summaries(state: any, ageOf: (n: string) => number | null) {
  return Object.fromEntries(Object.keys(state?.teams || {}).map((team) => [team, teamSummary(state, team, ageOf)]))
}

/** Fee for one base player, using the saved slot when there is one, otherwise their age. */
export function retentionFee(state: any, r: Retention, age: unknown) {
  const n = typeof age === 'number' ? age : parseInt(String(age ?? ''), 10)
  return feeFor(slotOf(r, () => (Number.isFinite(n) ? n : null)), settingsOf(state))
}
