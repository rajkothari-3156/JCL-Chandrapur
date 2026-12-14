// Reads the PDF CricHeroes gives from "Download Scorecard" into the same shape as a live scorecard.
// The PDF is laid out in columns, so each row's text pieces are placed under the nearest header.
import { getDocumentProxy } from 'unpdf'
import type { MatchData, PlayerLine } from '@/lib/cricheroes'
import { cleanName } from '@/lib/cricheroes'

type Item = { x: number; s: string }
type Row = { page: number; y: number; items: Item[]; text: string }

async function rowsOf(data: Uint8Array): Promise<Row[]> {
  const pdf = await getDocumentProxy(data)
  const out: Row[] = []
  for (let n = 1; n <= pdf.numPages; n++) {
    const tc = await (await pdf.getPage(n)).getTextContent()
    const byY = new Map<number, Item[]>()
    for (const it of tc.items as any[]) {
      const s = String(it.str || '').trim()
      if (!s) continue
      const y = Math.round(it.transform[5])
      const key = Array.from(byY.keys()).find((k) => Math.abs(k - y) <= 2) ?? y
      ;(byY.get(key) || byY.set(key, []).get(key)!).push({ x: it.transform[4], s })
    }
    for (const [y, items] of Array.from(byY.entries()).sort((a, b) => b[0] - a[0])) {
      items.sort((a, b) => a.x - b.x)
      out.push({ page: n, y, items, text: items.map((i) => i.s).join(' ') })
    }
  }
  return out
}

/** Put each piece of a row under the header column it sits in. */
function columns(header: Row, row: Row) {
  const cols = header.items.map((h) => ({ name: h.s, x: h.x, v: [] as string[] }))
  for (const it of row.items) {
    let c = cols[0]
    for (const col of cols) if (col.x <= it.x + 3) c = col
    c.v.push(it.s)
  }
  return Object.fromEntries(cols.map((c) => [c.name, c.v.join(' ').trim()]))
}

const num = (s: any) => (Number.isFinite(parseFloat(s)) ? parseFloat(s) : 0)
const nameOnly = (s: string) => cleanName(String(s).replace(/\((rhb|lhb)\)/gi, ' '))
const key = (s: string) => nameOnly(s).toLowerCase()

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

export async function parseScorecardPdf(data: Uint8Array, fileName = ''): Promise<MatchData> {
  const rows = await rowsOf(data)

  // Playing squads: a header row with the two team names, then "n  playerA  playerB" rows.
  const squads: Record<string, string[]> = {}
  const sq = rows.findIndex((r) => /^playing squad$/i.test(r.text))
  const teamsRow = sq >= 0 ? rows[sq + 1] : undefined
  if (teamsRow && teamsRow.items.length === 2) {
    const [a, b] = teamsRow.items
    squads[a.s] = []
    squads[b.s] = []
    for (const r of rows.slice(sq + 2)) {
      if (!/^\d+$/.test(r.items[0]?.s || '')) {
        if (/cricheroes\.com|JAIN CRICKET|League/i.test(r.text)) continue
        break
      }
      for (const it of r.items.slice(1)) (Math.abs(it.x - a.x) < Math.abs(it.x - b.x) ? squads[a.s] : squads[b.s]).push(nameOnly(it.s))
    }
  }
  const teamOf = (name: string) => Object.keys(squads).find((t) => squads[t].some((n) => n.toLowerCase() === key(name)))

  const lines = new Map<string, PlayerLine>()
  const line = (name: string, team: string) => {
    const k = key(name)
    let l = lines.get(k)
    if (!l) {
      l = { chId: null, name: nameOnly(name), team, runs: 0, balls: 0, fours: 0, sixes: 0, batted: false, wickets: 0, maidens: 0, catches: 0, stumpings: 0, runOuts: 0 }
      lines.set(k, l)
    }
    return l
  }
  for (const [team, names] of Object.entries(squads)) for (const n of names) line(n, team)

  // Innings: "<Team> 108/3 (8.0 Ov) (1st Innings) …", then the batting and bowling tables.
  const teams = Object.keys(squads)
  for (let i = 0; i < rows.length; i++) {
    const m = rows[i].text.match(/^(.+?)\s+\d+\/\d+\s+\([\d.]+\s*Ov\)\s*\((\d+)(st|nd|rd|th) Innings\)/i)
    if (!m) continue
    const bat = m[1].trim()
    const field = teams.find((t) => t !== bat) || ''
    let mode: 'none' | 'bat' | 'bowl' = 'none'
    let header: Row | null = null
    for (let j = i + 1; j < rows.length; j++) {
      const r = rows[j]
      if (/\((\d+)(st|nd|rd|th) Innings\)/i.test(r.text)) break
      if (r.items.some((x) => x.s === 'Batsman') && r.items.some((x) => x.s === 'Status')) {
        mode = 'bat'
        header = r
        continue
      }
      if (r.items.some((x) => x.s === 'Bowler')) {
        mode = 'bowl'
        header = r
        continue
      }
      if (!header || !/^\d+$/.test(r.items[0]?.s || '')) {
        if (/^(Extras|Total|To Bat|Fall of)/i.test(r.text)) mode = 'none'
        continue
      }
      const c = columns(header, r)
      if (mode === 'bat') {
        const l = line(c.Batsman, bat)
        l.batted = true
        l.runs += num(c.R)
        l.balls += num(c.B)
        l.fours += num(c['4s'])
        l.sixes += num(c['6s'])
        for (const f of fieldersOf(c.Status)) {
          const fl = line(f.name, teamOf(f.name) || field)
          if (f.kind === 'catch') fl.catches += 1
          else if (f.kind === 'stumping') fl.stumpings += 1
          else fl.runOuts += f.share
        }
      } else if (mode === 'bowl') {
        const l = line(c.Bowler, teamOf(c.Bowler) || field)
        l.wickets += num(c.W)
        l.maidens += num(c.M)
      }
    }
  }

  const result = rows.find((r) => /^Result\b/i.test(r.text))?.text.replace(/^Result\s*/i, '') || ''
  const id = fileName.match(/(\d{5,})/)?.[1] || `pdf-${teams.join('-').toLowerCase().replace(/\W+/g, '-')}`
  if (!lines.size || teams.length !== 2) throw new Error('Could not read this PDF — use the PDF from “Download Scorecard” on the CricHeroes match page')
  return { id, title: `${teams[0]} vs ${teams[1]}`, status: result ? 'past' : 'live', summary: result, players: Array.from(lines.values()) }
}
