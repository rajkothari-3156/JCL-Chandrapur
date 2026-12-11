// Squads per team (owner, base players, bought players) joined to registrations.
// Shared by the T-shirt sizes panel and the post-auction PDFs so both say the same thing.
import { retentionFee } from '@/lib/auctionRules'

export type Reg = {
  fullName: string
  tshirtSize: string | null
  contact?: string | null
  age?: string | number | null
  playingStyle?: string | null
}

export type SquadRow = {
  name: string
  role: 'Owner' | 'Base player' | 'Bought'
  /** Shown after the name in the WhatsApp message, e.g. "Owner" or "Owner, non-playing". */
  tag?: string
  points: number | null
  size: string | null
  contact: string | null
  playingStyle: string | null
}

export type Squad = { team: string; owner: { name: string; playing: boolean } | null; rows: SquadRow[] }

const norm = (s: string) => String(s || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()
const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '2XL', '3XL', '4XL']

/** Finds a registration by exact name, else by same first and last word (if that is unambiguous). */
export function regFinder(regs: Reg[]) {
  const exact = new Map(regs.map((r) => [norm(r.fullName), r]))
  const loose = new Map<string, Reg | null>()
  for (const r of regs) {
    const w = norm(r.fullName).split(' ')
    const k = `${w[0]}|${w[w.length - 1]}`
    loose.set(k, loose.has(k) ? null : r)
  }
  return (name: string): Reg | null => {
    const n = norm(name)
    if (exact.has(n)) return exact.get(n)!
    const w = n.split(' ')
    return loose.get(`${w[0]}|${w[w.length - 1]}`) || null
  }
}

export function buildSquads(state: any, regs: Reg[]): Squad[] {
  const find = regFinder(regs)
  return Object.entries<any>(state?.teams || {}).map(([team, t]) => {
    const rows: SquadRow[] = []
    const seen = new Set<string>()
    const add = (raw: string, role: SquadRow['role'], points: number | null, tag?: string) => {
      const name = String(raw || '').replace(/\s+/g, ' ').trim()
      if (!name || seen.has(norm(name))) return
      seen.add(norm(name))
      const r = find(name)
      rows.push({
        name,
        role,
        tag,
        points,
        size: String(r?.tshirtSize || '').trim().toUpperCase() || null,
        contact: r?.contact || null,
        playingStyle: r?.playingStyle || null,
      })
    }
    const owner = state?.owners?.[team] || null
    if (owner?.name) add(owner.name, 'Owner', null, owner.playing ? 'Owner' : 'Owner, non-playing')
    for (const r of state?.retentions?.[team] || []) add(r.fullName, 'Base player', retentionFee(state, r, find(r.fullName)?.age))
    for (const p of t.players || []) add(p.fullName, 'Bought', Number(p.points) || 0)
    // An owner who is also a base player keeps the Owner line; give it the base fee.
    if (owner?.name) {
      const base = (state?.retentions?.[team] || []).find((r: any) => norm(r.fullName) === norm(owner.name))
      if (base) rows[0].points = retentionFee(state, base, find(base.fullName)?.age)
    }
    return { team, owner, rows }
  })
}

export function sizeTally(rows: Array<{ size: string | null }>) {
  const counts: Record<string, number> = {}
  for (const r of rows) counts[r.size || '?'] = (counts[r.size || '?'] || 0) + 1
  const rank = (k: string) => (k === '?' ? 999 : SIZE_ORDER.indexOf(k) === -1 ? 500 : SIZE_ORDER.indexOf(k))
  return Object.entries(counts)
    .sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))
    .map(([k, n]) => `${k === '?' ? '❓' : k} × ${n}`)
    .join(', ')
}

export const TSHIRT_HEADER = '👕 *JCL 2026 – T-shirt sizes*\nPlease check your name and size, and reply with any corrections.'

export function tshirtTeamText(s: Squad) {
  const lines = s.rows.map((r, i) => `${i + 1}. ${r.name}${r.tag ? ` (${r.tag})` : ''} – ${r.size || '❓ please share'}`)
  return [`*${s.team}*`, ...lines, `_Sizes: ${sizeTally(s.rows)}_`].join('\n')
}

/** The exact WhatsApp message for one team. */
export const tshirtMessage = (s: Squad) => `${TSHIRT_HEADER}\n\n${tshirtTeamText(s)}`

export const tshirtAllMessage = (squads: Squad[]) =>
  [TSHIRT_HEADER, ...squads.map(tshirtTeamText), `*All teams:* ${sizeTally(squads.flatMap((s) => s.rows))}`].join('\n\n')
