// Server-side cache of player profiles (fair prices etc.), shared by API routes.
import { GET as getSortedRegistrations } from '@/app/api/registrations/sorted/route'
import { kv } from '@/lib/kv'
import { buildProfiles, loadProfileData, normName, PlayerProfile, ProfileData, Registration } from '@/lib/playerProfiles'

let DATA: { at: number; data: ProfileData } | null = null
let CACHE: { at: number; profiles: PlayerProfile[] } | null = null
const TTL = 60_000

export async function getProfiles(req: Request, force = false): Promise<PlayerProfile[]> {
  if (!force && CACHE && Date.now() - CACHE.at < TTL) return CACHE.profiles
  const origin = new URL(req.url).origin
  if (!DATA || Date.now() - DATA.at > 10 * TTL) {
    DATA = {
      at: Date.now(),
      data: await loadProfileData(async (p) => {
        const r = await fetch(origin + p, { cache: 'no-store' })
        if (!r.ok) throw new Error(`${p}: ${r.status}`)
        return r.text()
      }),
    }
  }
  const regRes = await getSortedRegistrations(new Request(origin + '/api/registrations/sorted'))
  let regs = (await regRes.json())?.data || []
  // Local dev without Google Sheet credentials: DEV_REGISTRATIONS_FROM=https://jcl-chandrapur.vercel.app
  if (!regs.length && process.env.NODE_ENV === 'development' && process.env.DEV_REGISTRATIONS_FROM) {
    regs = (await (await fetch(`${process.env.DEV_REGISTRATIONS_FROM}/api/registrations/sorted`, { cache: 'no-store' })).json())?.data || []
  }
  const state = (await kv.get('auction:state:v1')) || {}
  // Base players and owners who skipped this year's form still need a profile (and a card).
  const known = new Set(regs.map((r: Registration) => normName(r.fullName)))
  const extra = [
    ...Object.values<any>(state.retentions || {}).flat().map((r: any) => r?.fullName),
    ...Object.values<any>(state.owners || {}).map((o: any) => o?.name),
  ]
  for (const name of extra) {
    if (!name || known.has(normName(name))) continue
    known.add(normName(name))
    regs = [...regs, { fullName: name } as Registration]
  }
  const budgets = Object.values<any>(state.teams || {}).map((t) => Number(t.budget)).filter((n) => n > 0)
  const purse = budgets.length ? budgets.reduce((a, b) => a + b, 0) / budgets.length : undefined
  const profiles = buildProfiles(regs, DATA.data, { purse })
  CACHE = { at: Date.now(), profiles }
  return profiles
}

/** The past-season stats and name mappings behind the profiles (loaded with them). */
export async function getProfileData(req: Request): Promise<ProfileData> {
  if (!DATA) await getProfiles(req, true)
  return DATA!.data
}
