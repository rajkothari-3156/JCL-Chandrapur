// Saved draws and schedules store team names. When a team is renamed in the team
// setup (e.g. "Team 8" -> "Rajwada Royals"), bring those saved names up to date.
import { kv } from '@/lib/kv'

async function currentTeams(): Promise<string[]> {
  const raw = await kv.get('auction:state:v1')
  const state: any = typeof raw === 'string' ? JSON.parse(raw) : raw || {}
  return Object.keys(state.teams || {})
}

function namesIn(data: any): string[] {
  const s = new Set<string>()
  Object.keys(data?.teamNumbers || {}).forEach((t) => s.add(t))
  ;[...(data?.groupA || []), ...(data?.groupB || [])].forEach((t: string) => s.add(t))
  ;(data?.matches || []).forEach((m: any) => { s.add(m.teamA); s.add(m.teamB) })
  return [...s].filter(Boolean)
}

/**
 * Returns `data` with old team names replaced. Only renames when it is unambiguous:
 * exactly one saved name is no longer a team and exactly one team is missing from the saved data.
 */
export async function withCurrentTeamNames<T>(data: T): Promise<T> {
  const saved = namesIn(data)
  if (!saved.length) return data
  const teams = await currentTeams()
  if (!teams.length) return data
  const gone = saved.filter((n) => !teams.includes(n))
  const fresh = teams.filter((t) => !saved.includes(t))
  if (gone.length !== 1 || fresh.length !== 1) return data
  const [from, to] = [gone[0], fresh[0]]
  return JSON.parse(JSON.stringify(data).split(JSON.stringify(from).slice(1, -1)).join(JSON.stringify(to).slice(1, -1)))
}
