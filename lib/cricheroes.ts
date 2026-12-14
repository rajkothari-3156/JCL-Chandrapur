// Reads public CricHeroes pages (tournament match lists and match scorecards) for JCL Fantasy points.
// CricHeroes has no public API: its web pages embed the scorecard as data, which we parse here.
// If CricHeroes changes its pages this breaks loudly (the desk shows the error) rather than guessing.

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36'

export type PlayerLine = {
  /** CricHeroes player id, or null for a fielder known only by name. */
  chId: number | null
  name: string
  team: string
  runs: number
  balls: number
  fours: number
  sixes: number
  batted: boolean
  wickets: number
  maidens: number
  catches: number
  stumpings: number
  /** 1 for a direct run out, 0.5 each when two fielders share it. */
  runOuts: number
}
export type MatchData = {
  id: string
  title: string
  status: string // 'live' | 'past' | 'upcoming' | ...
  summary: string
  players: PlayerLine[]
}

async function page(url: string) {
  const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html' }, cache: 'no-store', signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new Error(`CricHeroes answered ${res.status} for ${url}`)
  return res.text()
}

/** The data the page streams to the browser (Next.js flight chunks), as one string. */
function flight(html: string) {
  let out = ''
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) {
    try {
      out += JSON.parse(m[1])
    } catch {}
  }
  return out
}

/** Parse the JSON value that follows `"key":` (first occurrence). */
function valueAt(text: string, key: string): any {
  const at = text.indexOf(`"${key}":`)
  if (at < 0) return undefined
  let i = at + key.length + 3
  const open = text[i]
  const close = open === '[' ? ']' : open === '{' ? '}' : null
  if (!close) return undefined
  let depth = 0
  let inStr = false
  for (let j = i; j < text.length; j++) {
    const c = text[j]
    if (inStr) {
      if (c === '\\') j++
      else if (c === '"') inStr = false
      continue
    }
    if (c === '"') inStr = true
    else if (c === open) depth++
    else if (c === close && --depth === 0) {
      try {
        return JSON.parse(text.slice(i, j + 1))
      } catch {
        return undefined
      }
    }
  }
  return undefined
}

export const tournamentIdOf = (s: string) => String(s || '').match(/tournament\/(\d+)/)?.[1] || (/^\d+$/.test(String(s).trim()) ? String(s).trim() : null)
export const matchIdOf = (s: string) => String(s || '').match(/scorecard\/(\d+)/)?.[1] || (/^\d+$/.test(String(s).trim()) ? String(s).trim() : null)

/** Match ids listed on the tournament's live and past match pages. */
export async function tournamentMatchIds(tid: string): Promise<string[]> {
  const ids = new Set<string>()
  for (const kind of ['live-matches', 'past-matches']) {
    const html = await page(`https://cricheroes.com/tournament/${tid}/jcl/matches/${kind}`)
    for (const m of html.matchAll(/scorecard\/(\d+)\//g)) ids.add(m[1])
  }
  return Array.from(ids)
}

/** Strip captain / keeper marks and titles so names compare cleanly. */
export const cleanName = (s: string) =>
  String(s || '')
    .replace(/\(\s*(c|wk|c\s*&\s*wk|sub|ip)\s*\)/gi, ' ')
    .replace(/[†*]/g, ' ')
    .replace(/^\s*(dr|mr)\.?\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim()
const nk = (s: string) => cleanName(s).toLowerCase()

/** Fielders credited by a dismissal like "c X b Y", "c & b Y", "st X b Y", "run out X / Y". */
function fieldersOf(howOut: string): Array<{ name: string; kind: 'catch' | 'stumping' | 'runout'; share: number }> {
  const h = String(howOut || '').replace(/\s+/g, ' ').trim()
  let m
  if ((m = h.match(/^c\s*(?:&|and)\s*b\s+(.+)$/i))) return [{ name: m[1], kind: 'catch', share: 1 }]
  if ((m = h.match(/^c\s+(.+?)\s+b\s+.+$/i))) return [{ name: m[1], kind: 'catch', share: 1 }]
  if ((m = h.match(/^st\s+(.+?)\s+b\s+.+$/i))) return [{ name: m[1], kind: 'stumping', share: 1 }]
  if ((m = h.match(/^run\s*out\s*\(?(.+?)\)?$/i))) {
    const names = m[1].split('/').map((x) => x.trim()).filter(Boolean)
    return names.map((name) => ({ name, kind: 'runout' as const, share: 1 / names.length }))
  }
  return []
}

const num = (v: any) => (Number.isFinite(Number(v)) ? Number(v) : 0)

export async function fetchMatch(id: string): Promise<MatchData> {
  const html = await page(`https://cricheroes.com/scorecard/${id}/jcl/match/scorecard`)
  const data = flight(html)
  const innings: any[] = valueAt(data, 'scoreCardData') || []
  const summary = valueAt(data, 'summaryData')?.data || {}
  const status = String(summary.status || (innings.length ? 'live' : 'upcoming'))

  const lines = new Map<string, PlayerLine>()
  const line = (chId: number | null, name: string, team: string) => {
    const k = chId ? `id:${chId}` : `name:${nk(name)}`
    let l = lines.get(k)
    if (!l) {
      l = { chId, name: cleanName(name), team, runs: 0, balls: 0, fours: 0, sixes: 0, batted: false, wickets: 0, maidens: 0, catches: 0, stumpings: 0, runOuts: 0 }
      lines.set(k, l)
    }
    return l
  }
  // Who plays for which team, so a fielder named in a dismissal gets their CricHeroes id.
  const squad: Record<string, Map<string, number>> = {}
  const addSquad = (team: string, id: number, name: string) => {
    ;(squad[team] ||= new Map()).set(nk(name), id)
  }
  const teams: string[] = innings.map((x) => String(x.teamName || ''))
  const otherTeam = (t: string) => teams.find((x) => x && x !== t) || ''
  for (const inn of innings) {
    const bat = String(inn.teamName || '')
    for (const b of [...(inn.batting || []), ...(inn.to_be_bat || [])]) if (b?.player_id) addSquad(bat, b.player_id, b.name)
    for (const b of inn.bowling || []) if (b?.player_id) addSquad(otherTeam(bat), b.player_id, b.name)
  }

  for (const inn of innings) {
    const bat = String(inn.teamName || '')
    const field = otherTeam(bat)
    for (const b of inn.batting || []) {
      const l = line(b.player_id || null, b.name, bat)
      l.batted = true
      l.runs += num(b.runs)
      l.balls += num(b.balls)
      l.fours += num(b['4s'])
      l.sixes += num(b['6s'])
      for (const f of fieldersOf(b.how_to_out)) {
        const id = squad[field]?.get(nk(f.name)) || null
        const fl = line(id, f.name, field)
        if (f.kind === 'catch') fl.catches += 1
        else if (f.kind === 'stumping') fl.stumpings += 1
        else fl.runOuts += f.share
      }
    }
    for (const b of inn.bowling || []) {
      const l = line(b.player_id || null, b.name, field)
      l.wickets += num(b.wickets)
      l.maidens += num(b.maidens)
    }
    for (const b of inn.to_be_bat || []) if (b?.player_id) line(b.player_id, b.name, bat)
  }

  const title = teams.filter(Boolean).length === 2 ? `${teams[0]} vs ${teams[1]}` : String(summary.match_summary?.summary || `Match ${id}`)
  return { id, title, status, summary: String(summary.match_summary?.summary || ''), players: Array.from(lines.values()) }
}

/** Dream11-style points for one player in one match. */
export function matchPoints(l: PlayerLine) {
  const bat = l.runs + l.fours + l.sixes * 2 + (l.runs >= 50 ? 8 : l.runs >= 25 ? 4 : 0)
  const bowl = l.wickets * 25 + (l.wickets >= 3 ? 4 : 0) + l.maidens * 12
  const field = l.catches * 8 + l.stumpings * 12 + Math.round(l.runOuts * 12)
  return { bat, bowl, field, total: bat + bowl + field }
}

export const SCORING = [
  ['Run', '1'],
  ['Four (bonus)', '+1'],
  ['Six (bonus)', '+2'],
  ['25 runs in an innings', '+4'],
  ['50 runs in an innings (instead of +4)', '+8'],
  ['Wicket', '25'],
  ['3 or more wickets in a match', '+4'],
  ['Maiden over', '12'],
  ['Catch', '8'],
  ['Stumping', '12'],
  ['Run out (shared if two fielders)', '12'],
  ['Captain', '2x'],
  ['Vice-captain', '1.5x'],
] as const
