import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { kv } from '@/lib/kv'
import { resetPlay, scoreRound, unscoreRound } from '@/lib/predictions'
import { scoreBulk, unscoreBulk } from '@/lib/bulkPredictions'
import { applySeedUpdates, Availability, SEED_VERSION, seedAvailability } from '@/lib/availability'
import { GET as getSortedRegistrations } from '@/app/api/registrations/sorted/route'
import { ageIndex, AgeSlot, DEFAULT_SETTINGS, normKey as normName, isValidPrice, Retention, settingsOf, summaries, teamSummary } from '@/lib/auctionRules'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const STATE_KEY = 'auction:state:v1'

type Sale = { team: string; points: number; time: string; /** set it was sold in */ set?: number }
type State = {
  teams: Record<string, { budget: number; players: Array<{ fullName: string; points: number; time: string }> }>
  sold: Record<string, Sale>
  owners: Record<string, { name: string; playing: boolean }>
  retentions: Record<string, Retention[]>
  unsold: Array<{ fullName: string; time: string; rounds?: number; unassigned?: boolean }>
  currentPick: { fullName: string; time: string } | null
  settings?: typeof DEFAULT_SETTINGS
  /** Set when the first player goes up; locks fans' pre-auction price predictions. */
  startedAt?: string | null
  /** Registered players taken out of the auction (e.g. not available on tournament dates). */
  withdrawn: Array<{ fullName: string; reason?: string; time: string }>
  /** The set of players currently being auctioned (drawn at random, usually 10). `done` = sold or passed. */
  currentSet: AuctionSet | null
  /** How many sets have been drawn so far (numbers the next set). */
  setCount: number
  /** Manual switch on the desk: closes every fan price prediction. */
  predictionsClosed: boolean
  /** Set by the desk when the auction is over; opens Fantasy on /play. */
  finishedAt: string | null
  /** Availability note per player (key = normalized name), shown for the player on the block. */
  availability: Availability
  /** Which batch of built-in notes has been merged (see SEED_UPDATES). */
  availabilityVersion: number
}
type AuctionSet = { no: number; players: string[]; done: string[]; drawnAt: string }

const SET_MAX = 20

async function readState(): Promise<State> {
  // Don't swallow read errors: treating a failed read as "empty" and then saving would wipe the auction.
  const base: any = (await kv.get(STATE_KEY)) || {}
  return {
    teams: base.teams || {},
    sold: base.sold || {},
    owners: base.owners || {},
    retentions: base.retentions || {},
    unsold: base.unsold || [],
    currentPick: base.currentPick || null,
    settings: settingsOf(base),
    startedAt: base.startedAt || null,
    withdrawn: base.withdrawn || [],
    currentSet: base.currentSet || null,
    setCount: Number(base.setCount) || 0,
    predictionsClosed: Boolean(base.predictionsClosed),
    finishedAt: base.finishedAt || null,
    availability: base.availability ? applySeedUpdates(base.availability, Number(base.availabilityVersion) || 1) : seedAvailability(),
    availabilityVersion: SEED_VERSION,
  }
}

/** A player in the current set has been dealt with (sold, unsold, unassigned or withdrawn). */
function markDone(state: State, key: string) {
  const set = state.currentSet
  if (!set) return
  if (set.players.some((p) => normName(p) === key) && !set.done.some((d) => normName(d) === key)) set.done.push(key)
}

const writeState = (state: State) => kv.set(STATE_KEY, state)

// Registrations are only needed for ages (base-fee slots). Called in-process: the old code fetched
// NEXT_PUBLIC_BASE_URL, which isn't set on Vercel, so base fees silently counted as 0 there.
let REGS: { at: number; data: any[] } | null = null
async function fetchRegistrations(): Promise<any[]> {
  if (REGS && Date.now() - REGS.at < 60_000) return REGS.data
  try {
    const res = await getSortedRegistrations(new Request('http://localhost/api/registrations/sorted'))
    const data = (await res.json())?.data || []
    if (data.length) REGS = { at: Date.now(), data }
    return data
  } catch (e) {
    console.error('Failed to load registrations for base fees:', e)
    return REGS?.data || []
  }
}

async function respond(state: State, extra: Record<string, unknown> = {}) {
  const ageOf = ageIndex(await fetchRegistrations())
  return NextResponse.json({ ok: true, ...extra, state: { ...state, summary: summaries(state, ageOf) } })
}
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status })

const retainedBy = (state: State, key: string) =>
  Object.entries(state.retentions || {}).find(([, arr]) => (arr || []).some((r) => normName(r.fullName) === key))?.[0]

export async function GET() {
  try {
    const state = await readState()
    const ageOf = ageIndex(await fetchRegistrations())
    return NextResponse.json({ ...state, summary: summaries(state, ageOf) })
  } catch (e: any) {
    return NextResponse.json({ error: 'Failed to read auction state', details: e?.message ?? String(e) }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const denied = requireAdmin(req)
  if (denied) return denied
  try {
    const body = await req.json()
    const action = body?.action
    const state = await readState()

    if (action === 'sell') {
      const fullName = String(body.fullName || '').trim()
      const team = String(body.team || '').trim()
      const points = Number(body.points)
      if (!fullName || !team || !Number.isInteger(points) || points < 0) return fail('Pick a team and enter whole points')
      if (!isValidPrice(points)) return fail('Price must be 50 or a multiple of 100')
      if (!state.teams[team]) return fail(`Unknown team "${team}"`, 404)
      const key = normName(fullName)
      if (state.sold[key]) return fail(`${fullName} is already sold to ${state.sold[key].team}`, 409)
      const ret = retainedBy(state, key)
      if (ret) return fail(`${fullName} is a base player of ${ret}`, 409)
      const s = settingsOf(state)
      const sum = teamSummary(state, team, ageIndex(await fetchRegistrations()))
      if (!body.force) {
        if (sum.slotsLeft <= 0) return fail(`${team} already has a full squad (${s.squadSize})`, 422)
        if (points < s.minBid) return fail(`Minimum bid is ${s.minBid}`, 422)
        if (points > sum.maxBid)
          return fail(`${team} can bid at most ${sum.maxBid} (needs ${s.minBid} for each of ${sum.slotsLeft - 1} more players)`, 422)
      }
      const time = new Date().toISOString()
      state.teams[team].players.push({ fullName, points, time })
      const inSet = state.currentSet?.players.some((p) => normName(p) === key) ? state.currentSet!.no : undefined
      state.sold[key] = inSet ? { team, points, time, set: inSet } : { team, points, time }
      state.unsold = state.unsold.filter((u) => normName(u.fullName) !== key)
      markDone(state, key)
      const pickForScoring = state.currentPick
      state.currentPick = null
      await writeState(state)
      state.startedAt = state.startedAt || new Date().toISOString()
      await writeState(state)
      await scoreRound(pickForScoring, fullName, team, points)
      await scoreBulk(fullName, points, team)
      return respond(state)
    }

    if (action === 'unsell') {
      const fullName = String(body.fullName || '').trim()
      const key = normName(fullName)
      const sale = state.sold[key]
      if (!sale) return fail('Player not sold', 404)
      if (state.teams[sale.team]) state.teams[sale.team].players = state.teams[sale.team].players.filter((p) => normName(p.fullName) !== key)
      delete state.sold[key]
      if (state.currentSet) state.currentSet.done = state.currentSet.done.filter((d) => normName(d) !== key)
      await writeState(state)
      await unscoreRound(fullName)
      await unscoreBulk(fullName)
      return respond(state)
    }

    if (action === 'updatePoints') {
      const team = String(body.team || '').trim()
      const fullName = String(body.fullName || '').trim()
      const points = Number(body.points)
      if (!team || !fullName || !Number.isInteger(points) || points < 0) return fail('Invalid points')
      if (!isValidPrice(points)) return fail('Price must be 50 or a multiple of 100')
      if (!state.teams[team]) return fail('Team not found', 404)
      const key = normName(fullName)
      let found = false
      state.teams[team].players = state.teams[team].players.map((p) => {
        if (normName(p.fullName) === key) {
          found = true
          return { ...p, points }
        }
        return p
      })
      if (!found) return fail('Player not found in team', 404)
      if (state.sold[key]) state.sold[key].points = points
      await writeState(state)
      if (state.sold[key]) {
        await unscoreBulk(fullName)
        await scoreBulk(fullName, points, state.sold[key].team)
      }
      return respond(state)
    }

    // Whole-league setup: teams, budgets, owners, base players and rules in one save.
    if (action === 'setupTeams') {
      const rows: any[] = Array.isArray(body.teams) ? body.teams : []
      const s = { ...settingsOf(state) }
      for (const k of Object.keys(DEFAULT_SETTINGS) as Array<keyof typeof DEFAULT_SETTINGS>) {
        const v = Number(body.settings?.[k])
        if (Number.isInteger(v) && v >= 0) s[k] = v
      }
      if (s.squadSize < 2) return fail('Squad size must be at least 2')
      const names = rows.map((r) => String(r?.name || '').trim())
      if (!names.length || names.some((n) => !n)) return fail('Every team needs a name')
      const lower = names.map((n) => n.toLowerCase())
      if (new Set(lower).size !== lower.length) return fail('Two teams have the same name')

      // teams being dropped must not have bought anyone yet
      for (const old of Object.keys(state.teams)) {
        if (!names.includes(old) && (state.teams[old].players || []).length)
          return fail(`Can't remove "${old}" — it already bought players. Delete its sales first.`, 409)
      }

      const seen = new Map<string, string>()
      const nextTeams: State['teams'] = {}
      const nextRet: State['retentions'] = {}
      const nextOwners: State['owners'] = {}
      for (const r of rows) {
        const name = String(r.name).trim()
        const budget = Number(r.budget)
        if (!Number.isInteger(budget) || budget < 0) return fail(`Budget for ${name} must be a whole number`)
        nextTeams[name] = { budget, players: state.teams[name]?.players || [] }
        const owner = String(r.owner?.name || '').trim()
        if (owner) nextOwners[name] = { name: owner, playing: !!r.owner?.playing }
        const list: Retention[] = []
        for (const slot of ['below35', '35plus'] as AgeSlot[]) {
          const player = String(r.base?.[slot] || '').trim()
          if (!player) continue
          const key = normName(player)
          if (seen.has(key)) return fail(`${player} is a base player for both ${seen.get(key)} and ${name}`, 409)
          if (state.sold[key]) return fail(`${player} was already sold to ${state.sold[key].team}`, 409)
          seen.set(key, name)
          const prev = (state.retentions[name] || []).find((x) => normName(x.fullName) === key)
          list.push({ fullName: player, time: prev?.time || new Date().toISOString(), category: slot })
        }
        nextRet[name] = list
        if (list.length + nextTeams[name].players.length > s.squadSize) return fail(`${name} has more players than the squad size`)
      }
      state.teams = nextTeams
      state.retentions = nextRet
      state.owners = nextOwners
      state.settings = s
      // base players can't also sit in the unsold queue
      state.unsold = state.unsold.filter((u) => !seen.has(normName(u.fullName)))
      await writeState(state)
      return respond(state)
    }

    if (action === 'setBudget') {
      const name = String(body.name || '').trim()
      const budget = Number(body.budget)
      if (!state.teams[name]) return fail('Team not found', 404)
      if (!Number.isInteger(budget) || budget < 0) return fail('Invalid budget')
      state.teams[name].budget = budget
      await writeState(state)
      return respond(state)
    }

    if (action === 'unsold') {
      const fullName = String(body.fullName || '').trim()
      if (!fullName) return fail('fullName required')
      const key = normName(fullName)
      if (state.sold[key]) return fail('Player already sold', 409)
      const idx = state.unsold.findIndex((u) => normName(u.fullName) === key)
      if (idx === -1) state.unsold.push({ fullName, time: new Date().toISOString(), rounds: 1, unassigned: false })
      else {
        const existing = state.unsold[idx]
        state.unsold[idx] = { ...existing, rounds: Math.max(1, Number(existing.rounds || 1)) + 1, time: new Date().toISOString() }
      }
      markDone(state, key)
      state.currentPick = null
      await writeState(state)
      return respond(state)
    }

    if (action === 'withdraw') {
      const fullName = String(body.fullName || '').trim()
      if (!fullName) return fail('fullName required')
      const key = normName(fullName)
      if (state.sold[key]) return fail('Player already sold', 409)
      if (!state.withdrawn.some((w) => normName(w.fullName) === key)) {
        state.withdrawn.push({ fullName, reason: String(body.reason || '').trim() || undefined, time: new Date().toISOString() })
      }
      state.unsold = state.unsold.filter((u) => normName(u.fullName) !== key)
      if (state.currentPick && normName(state.currentPick.fullName) === key) state.currentPick = null
      markDone(state, key)
      await writeState(state)
      return respond(state)
    }

    if (action === 'reinstate') {
      const key = normName(String(body.fullName || ''))
      state.withdrawn = state.withdrawn.filter((w) => normName(w.fullName) !== key)
      await writeState(state)
      return respond(state)
    }

    if (action === 'markUnassigned') {
      const key = normName(body.fullName)
      const i = state.unsold.findIndex((u) => normName(u.fullName) === key)
      if (i === -1) return fail('Player not in unsold queue', 404)
      const existing = state.unsold[i]
      state.unsold[i] = { ...existing, unassigned: true, time: new Date().toISOString(), rounds: Math.max(1, Number(existing.rounds || 1)) }
      markDone(state, key)
      state.currentPick = null
      await writeState(state)
      return respond(state)
    }

    if (action === 'clearUnsold') {
      state.unsold = []
      await writeState(state)
      return respond(state)
    }

    if (action === 'restoreUnassigned') {
      state.unsold = state.unsold.map((u) => (u.unassigned ? { ...u, unassigned: false, time: new Date().toISOString() } : u))
      await writeState(state)
      return respond(state)
    }

    if (action === 'setCurrentPick') {
      const fullName = String(body.fullName || '').trim()
      if (!fullName) return fail('fullName required')
      const key = normName(fullName)
      if (state.sold[key]) return fail(`${fullName} is already sold`, 409)
      if (retainedBy(state, key)) return fail(`${fullName} is a base player`, 409)
      state.currentPick = { fullName, time: new Date().toISOString() }
      state.startedAt = state.startedAt || state.currentPick.time // first player up: predictions lock
      await writeState(state)
      return respond(state)
    }

    // Draw the next set: the desk sends the randomly chosen names; they go on the big screens and
    // fans can call their prices for the whole set on /play.
    if (action === 'drawSet') {
      const names: string[] = Array.isArray(body.players) ? body.players.map((n: any) => String(n || '').trim()).filter(Boolean) : []
      if (!names.length) return fail('No players to draw')
      if (names.length > SET_MAX) return fail(`A set can have at most ${SET_MAX} players`)
      const keys = names.map(normName)
      if (new Set(keys).size !== keys.length) return fail('The same player is in the set twice')
      const withdrawn = new Set(state.withdrawn.map((w) => normName(w.fullName)))
      for (const [i, key] of keys.entries()) {
        if (state.sold[key]) return fail(`${names[i]} is already sold`, 409)
        if (retainedBy(state, key)) return fail(`${names[i]} is a base player`, 409)
        if (withdrawn.has(key)) return fail(`${names[i]} is withdrawn`, 409)
      }
      const open = state.currentSet ? state.currentSet.players.filter((p) => !state.currentSet!.done.some((d) => normName(d) === normName(p))) : []
      if (open.length && !body.force) return fail(`Set ${state.currentSet!.no} still has ${open.length} player(s) to go`, 409)
      if (state.currentPick) return fail(`Finish ${state.currentPick.fullName} first`, 409)
      state.setCount = (state.setCount || 0) + 1
      state.currentSet = { no: state.setCount, players: names, done: [], drawnAt: new Date().toISOString() }
      state.startedAt = state.startedAt || state.currentSet.drawnAt // first set drawn: the auction has started
      await writeState(state)
      return respond(state)
    }

    // Drop the current set: players not yet done go back into the pool.
    if (action === 'clearSet') {
      if (state.currentPick) return fail(`Finish ${state.currentPick.fullName} first`, 409)
      if (state.currentSet && !state.currentSet.done.length) state.setCount = Math.max(0, state.setCount - 1) // nothing happened in it: reuse the number
      state.currentSet = null
      await writeState(state)
      return respond(state)
    }

    if (action === 'setFinished') {
      state.finishedAt = body.finished ? state.finishedAt || new Date().toISOString() : null
      await writeState(state)
      return respond(state)
    }

    // Add, change or clear (empty text) availability notes: { entries: [{ fullName, text }] }
    if (action === 'setAvailability') {
      const entries = Array.isArray(body.entries) ? body.entries : [{ fullName: body.fullName, text: body.text }]
      for (const e of entries) {
        const fullName = String(e?.fullName || '').trim()
        if (!fullName) continue
        const text = String(e?.text || '').trim().slice(0, 200)
        const key = normName(fullName)
        if (text) state.availability[key] = { fullName, text, time: new Date().toISOString() }
        else delete state.availability[key]
      }
      await writeState(state)
      return respond(state)
    }

    if (action === 'setPredictionsOpen') {
      state.predictionsClosed = !body.open
      await writeState(state)
      return respond(state)
    }

    // Start the auction over: undo every sale and clear the unsold queue and the player on the block.
    // Also resets the fans' live game (calls, results, leaderboard). Keeps teams, budgets, owners,
    // base players, rules, withdrawn players and fans' pre-auction price lists.
    if (action === 'restartAuction') {
      await resetPlay(state.currentPick)
      for (const name of Object.keys(state.teams)) state.teams[name] = { ...state.teams[name], players: [] }
      state.sold = {}
      state.unsold = []
      state.currentPick = null
      state.startedAt = null
      state.currentSet = null
      state.setCount = 0
      state.finishedAt = null
      await writeState(state)
      return respond(state)
    }

    if (action === 'clearCurrentPick') {
      state.currentPick = null
      await writeState(state)
      return respond(state)
    }

    return fail('Unknown action')
  } catch (e: any) {
    return NextResponse.json({ error: 'Failed to update auction state', details: e?.message ?? String(e) }, { status: 500 })
  }
}

