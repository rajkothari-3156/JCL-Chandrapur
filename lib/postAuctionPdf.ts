// Post-auction PDFs: one package per team, plus one PDF per topic.
// Runs in the browser (jsPDF).
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { teamLogo } from '@/lib/teams'
import { Squad, buildSquads, Reg, tshirtMessage } from '@/lib/squads'
import {
  KNOCKOUTS, KNOCKOUT_DAY, MATCH_START, PRACTICE_DAYS, SEASON, TEAM_COLOURS, TOURNAMENT_DAYS, TeamColour, VENUE, prettyDate,
} from '@/lib/season'

export type Fixture = { id: string; teamA: string; teamB: string; date: string; time: string; day: string; matchNumber?: number }
export type PostAuctionData = {
  state: any
  regs: Reg[]
  colours: { colors: Record<string, { owner: string; bidAmount: number } | null>; ownerTeams: Record<string, string> }
  numbers: { teamNumbers: Record<string, number>; groupA: string[]; groupB: string[] }
  practice: { matches: Fixture[] }
  matches: { matches: Fixture[] }
}

const INK: [number, number, number] = [17, 24, 39]
const GOLD: [number, number, number] = [212, 160, 23]
const MUTED: [number, number, number] = [100, 100, 110]
const M = 14 // page margin (mm)

const rgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '')
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}
/** Helvetica in jsPDF has no emoji; keep the WhatsApp text otherwise identical. */
const pdfText = (s: string) => s.replace(/👕\s*/g, '').replace(/❓/g, '?')
const fileSafe = (s: string) => s.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '')
const generatedOn = () => new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

export function teamColour(d: PostAuctionData, team: string): TeamColour | null {
  for (const [name, c] of Object.entries(d.colours?.colors || {})) {
    if (c && d.colours.ownerTeams?.[c.owner] === team) return TEAM_COLOURS.find((t) => t.name === name) || null
  }
  return null
}
export const teamGroup = (d: PostAuctionData, team: string) =>
  d.numbers?.groupA?.includes(team) ? 'A' : d.numbers?.groupB?.includes(team) ? 'B' : null

async function logoDataUrl(team: string): Promise<string | null> {
  const src = teamLogo(team)
  if (!src) return null
  try {
    const blob = await (await fetch(src)).blob()
    return await new Promise((res) => {
      const fr = new FileReader()
      fr.onload = () => res(String(fr.result))
      fr.onerror = () => res(null)
      fr.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

const lastY = (doc: jsPDF) => ((doc as any).lastAutoTable?.finalY as number) || 40

function footer(doc: jsPDF) {
  const n = doc.getNumberOfPages()
  const w = doc.internal.pageSize.getWidth()
  const h = doc.internal.pageSize.getHeight()
  for (let i = 1; i <= n; i++) {
    doc.setPage(i)
    doc.setFontSize(8)
    doc.setTextColor(...MUTED)
    doc.text(`${SEASON} · ${VENUE}`, M, h - 8)
    doc.text(`Generated ${generatedOn()} · Page ${i} of ${n}`, w - M, h - 8, { align: 'right' })
  }
}

/** Page title band. Returns the y position below it. */
function titleBand(doc: jsPDF, title: string, subtitle: string, colour?: TeamColour | null, logo?: string | null) {
  const w = doc.internal.pageSize.getWidth()
  const fill = colour ? rgb(colour.hex) : INK
  const text = colour ? rgb(colour.textColor) : ([255, 255, 255] as [number, number, number])
  doc.setFillColor(...fill)
  doc.rect(0, 0, w, 34, 'F')
  if (colour?.name === 'White') {
    doc.setDrawColor(200, 200, 200)
    doc.line(0, 34, w, 34)
  }
  let x = M
  if (logo) {
    doc.setFillColor(255, 255, 255)
    doc.roundedRect(M - 1, 4, 28, 26, 2, 2, 'F')
    try {
      doc.addImage(logo, 'JPEG', M, 5, 26, 24)
    } catch {}
    x = M + 32
  }
  doc.setTextColor(...text)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(20)
  doc.text(title, x, 17)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(subtitle, x, 25)
  doc.setTextColor(...INK)
  return 44
}

function sectionTitle(doc: jsPDF, y: number, title: string) {
  if (y > doc.internal.pageSize.getHeight() - 40) {
    doc.addPage()
    y = 20
  }
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.setTextColor(...INK)
  doc.text(title, M, y)
  doc.setDrawColor(...GOLD)
  doc.setLineWidth(0.6)
  doc.line(M, y + 1.5, M + 30, y + 1.5)
  doc.setFont('helvetica', 'normal')
  return y + 5
}

function note(doc: jsPDF, y: number, text: string) {
  doc.setFontSize(10)
  doc.setTextColor(...MUTED)
  const lines = doc.splitTextToSize(text, doc.internal.pageSize.getWidth() - 2 * M)
  doc.text(lines, M, y + 4)
  doc.setTextColor(...INK)
  return y + 4 + lines.length * 5
}

const tableStyle = (colour?: TeamColour | null) => ({
  styles: { fontSize: 9, cellPadding: 2 },
  headStyles: { fillColor: colour && colour.name !== 'White' ? rgb(colour.hex) : INK, textColor: colour && colour.name !== 'White' ? rgb(colour.textColor) : ([255, 255, 255] as [number, number, number]) },
  alternateRowStyles: { fillColor: [246, 246, 248] as [number, number, number] },
  margin: { left: M, right: M },
})

function squadTable(doc: jsPDF, y: number, s: Squad, colour?: TeamColour | null) {
  autoTable(doc, {
    startY: y,
    head: [['#', 'Player', 'Role', 'Points', 'Phone', 'Size']],
    body: s.rows.map((r, i) => [
      i + 1,
      r.name,
      r.role === 'Owner' ? (s.owner?.playing ? 'Owner (playing)' : 'Owner (non-playing)') : r.role,
      r.points ?? '',
      r.contact || '',
      r.size || '?',
    ]),
    columnStyles: { 0: { cellWidth: 8 }, 3: { halign: 'right', cellWidth: 18 }, 5: { halign: 'center', cellWidth: 14 } },
    ...tableStyle(colour),
  })
  return lastY(doc) + 10
}

// Only this season's fixtures (old saved schedules can still carry last year's dates).
const inDays = (list: Fixture[] | undefined, days: { date: string }[]) => (list || []).filter((m) => days.some((d) => d.date === m.date))
const seasonPractice = (d: PostAuctionData) => inDays(d.practice?.matches, PRACTICE_DAYS)
const seasonMatches = (d: PostAuctionData) => inDays(d.matches?.matches, TOURNAMENT_DAYS)
const NOT_YET = 'Not generated for this season yet. Draw team numbers and press Generate on the Team Numbers page.'

const opponent = (m: Fixture, team: string) => (m.teamA === team ? m.teamB : m.teamA)
const fixturesFor = (list: Fixture[] | undefined, team: string) =>
  (list || []).filter((m) => m.teamA === team || m.teamB === team).sort((a, b) => a.date.localeCompare(b.date) || (a.matchNumber ?? 0) - (b.matchNumber ?? 0) || a.time.localeCompare(b.time))

// ---------- One package per team ----------

export async function teamPackagePdf(d: PostAuctionData, team: string) {
  const squad = buildSquads(d.state, d.regs).find((s) => s.team === team)
  if (!squad) throw new Error(`No team called ${team}`)
  const colour = teamColour(d, team)
  const group = teamGroup(d, team)
  const num = d.numbers?.teamNumbers?.[team]
  const doc = new jsPDF()
  const bits = [num ? `Team No. ${num}` : null, group ? `Group ${group}` : null, colour ? `Colour: ${colour.name}` : null, squad.owner?.name ? `Owner: ${squad.owner.name}` : null]
  let y = titleBand(doc, team, bits.filter(Boolean).join('  ·  ') || SEASON, colour, await logoDataUrl(team))

  y = sectionTitle(doc, y, `Squad (${squad.rows.length} players)`)
  y = squadTable(doc, y, squad, colour)

  y = sectionTitle(doc, y, 'Practice schedule')
  const practice = fixturesFor(seasonPractice(d), team)
  if (practice.length) {
    autoTable(doc, {
      startY: y,
      head: [['Date', 'Day', 'Time', 'Practice match vs']],
      body: practice.map((m) => [prettyDate(m.date), m.day, m.time, opponent(m, team)]),
      ...tableStyle(colour),
    })
    y = lastY(doc) + 10
  } else y = note(doc, y, NOT_YET) + 6

  y = sectionTitle(doc, y, 'Tournament matches')
  const games = fixturesFor(seasonMatches(d), team)
  if (games.length) {
    autoTable(doc, {
      startY: y,
      head: [['Match', 'Date', 'Day', 'Day starts', 'Opponent']],
      body: games.map((m) => [`#${m.matchNumber ?? ''}`, prettyDate(m.date), m.day, m.time, opponent(m, team)]),
      ...tableStyle(colour),
    })
    y = lastY(doc) + 4
    y = note(doc, y, `Matches are played in order from ${MATCH_START}; be at the ground 30 minutes before your match. Semi-finals and the final are on ${KNOCKOUT_DAY.day}, ${prettyDate(KNOCKOUT_DAY.date)}.`) + 6
  } else y = note(doc, y, NOT_YET) + 6

  doc.setFont('courier', 'normal')
  doc.setFontSize(9)
  const lines = doc.splitTextToSize(pdfText(tshirtMessage(squad)), doc.internal.pageSize.getWidth() - 2 * M - 6)
  const boxH = lines.length * 3.8 + 5
  // Keep the heading with its box.
  if (y + 5 + boxH > doc.internal.pageSize.getHeight() - 16) {
    doc.addPage()
    y = 20
  }
  y = sectionTitle(doc, y, 'T-shirt sizes (please confirm)')
  doc.setFont('courier', 'normal')
  doc.setFontSize(9)
  doc.setFillColor(246, 246, 248)
  doc.roundedRect(M, y, doc.internal.pageSize.getWidth() - 2 * M, boxH, 2, 2, 'F')
  doc.text(lines, M + 3, y + 6)
  doc.setFont('helvetica', 'normal')

  footer(doc)
  doc.save(`${SEASON.replace(' ', '-')}-${fileSafe(team)}.pdf`)
}

// ---------- One PDF per topic ----------

export async function allTeamsPdf(d: PostAuctionData) {
  const doc = new jsPDF()
  const squads = buildSquads(d.state, d.regs)
  for (let i = 0; i < squads.length; i++) {
    const s = squads[i]
    if (i) doc.addPage()
    const colour = teamColour(d, s.team)
    const group = teamGroup(d, s.team)
    const sub = [`${s.rows.length} players`, group ? `Group ${group}` : null, colour ? colour.name : null, s.owner?.name ? `Owner: ${s.owner.name}` : null]
    const y = titleBand(doc, s.team, sub.filter(Boolean).join('  ·  '), colour, await logoDataUrl(s.team))
    squadTable(doc, y, s, colour)
  }
  footer(doc)
  doc.save(`${SEASON.replace(' ', '-')}-Teams.pdf`)
}

export function coloursPdf(d: PostAuctionData) {
  const doc = new jsPDF()
  let y = titleBand(doc, 'Team Colours', SEASON)
  const teams = Object.keys(d.state?.teams || {})
  const rows = teams.map((team) => {
    const c = teamColour(d, team)
    const owner = d.state?.owners?.[team]?.name || ''
    return { team, owner, c, group: teamGroup(d, team), num: d.numbers?.teamNumbers?.[team] }
  })
  autoTable(doc, {
    startY: y,
    head: [['Team', 'Owner', 'No.', 'Group', 'Colour']],
    body: rows.map((r) => [r.team, r.owner, r.num ?? '', r.group ?? '', r.c?.name || 'Not assigned']),
    didParseCell: (h) => {
      if (h.section !== 'body' || h.column.index !== 4) return
      const c = rows[h.row.index]?.c
      if (!c) return
      h.cell.styles.fillColor = rgb(c.hex)
      h.cell.styles.textColor = rgb(c.textColor)
      h.cell.styles.fontStyle = 'bold'
      if (c.name === 'White') h.cell.styles.lineWidth = 0.2
    },
    ...tableStyle(),
  })
  y = lastY(doc) + 6
  const missing = rows.filter((r) => !r.c).length
  if (missing) note(doc, y, `${missing} team${missing === 1 ? '' : 's'} still without a colour.`)
  footer(doc)
  doc.save(`${SEASON.replace(' ', '-')}-Team-Colours.pdf`)
}

export function practicePdf(d: PostAuctionData) {
  const doc = new jsPDF()
  const range = `${prettyDate(PRACTICE_DAYS[0].date)} – ${prettyDate(PRACTICE_DAYS[PRACTICE_DAYS.length - 1].date)}`
  let y = titleBand(doc, 'Practice Schedule', `${range}  ·  ${VENUE}`)
  const list = d.practice?.matches || []
  if (!list.length) note(doc, y, NOT_YET)
  for (const day of PRACTICE_DAYS) {
    const ms = list.filter((m) => m.date === day.date)
    if (!ms.length) continue
    y = sectionTitle(doc, y, `${day.day}, ${prettyDate(day.date)}`)
    autoTable(doc, { startY: y, head: [['Time', 'Team', 'vs', 'Team']], body: ms.map((m) => [m.time, m.teamA, 'vs', m.teamB]), columnStyles: { 2: { halign: 'center', cellWidth: 12 } }, ...tableStyle() })
    y = lastY(doc) + 10
  }
  footer(doc)
  doc.save(`${SEASON.replace(' ', '-')}-Practice-Schedule.pdf`)
}

export function matchesPdf(d: PostAuctionData) {
  const doc = new jsPDF()
  const range = `${prettyDate(TOURNAMENT_DAYS[0].date)} – ${prettyDate(TOURNAMENT_DAYS[TOURNAMENT_DAYS.length - 1].date)}`
  let y = titleBand(doc, 'Match Schedule', `${range}  ·  ${VENUE}`)
  const num = (t: string) => d.numbers?.teamNumbers?.[t]
  if (d.numbers?.groupA?.length) {
    y = sectionTitle(doc, y, 'Groups')
    const a = [...d.numbers.groupA].sort((x, z) => (num(x) ?? 0) - (num(z) ?? 0))
    const b = [...d.numbers.groupB].sort((x, z) => (num(x) ?? 0) - (num(z) ?? 0))
    autoTable(doc, {
      startY: y,
      head: [['Group A', 'Group B']],
      body: a.map((t, i) => [`${num(t)}. ${t}`, b[i] ? `${num(b[i])}. ${b[i]}` : '']),
      ...tableStyle(),
    })
    y = lastY(doc) + 10
  }
  const list = seasonMatches(d)
  if (!list.length) y = note(doc, y, NOT_YET) + 6
  for (const day of TOURNAMENT_DAYS) {
    const ms = list.filter((m) => m.date === day.date).sort((a, b) => (a.matchNumber ?? 0) - (b.matchNumber ?? 0))
    const ko = day.date === KNOCKOUT_DAY.date ? KNOCKOUTS : []
    if (!ms.length && !ko.length) continue
    y = sectionTitle(doc, y, `${day.day}, ${prettyDate(day.date)} – from ${MATCH_START}`)
    const groupOf = (t: string) => teamGroup(d, t) || ''
    autoTable(doc, {
      startY: y,
      head: [['Match', 'Stage', 'Fixture']],
      body: [
        ...ms.map((m) => [`#${m.matchNumber ?? ''}`, `Group ${groupOf(m.teamA)}`, `${m.teamA}  vs  ${m.teamB}`]),
        ...ko.map((k) => [`#${k.matchNumber}`, k.label, k.teams]),
      ],
      columnStyles: { 0: { cellWidth: 16 }, 1: { cellWidth: 30 } },
      ...tableStyle(),
    })
    y = lastY(doc) + 10
  }
  footer(doc)
  doc.save(`${SEASON.replace(' ', '-')}-Match-Schedule.pdf`)
}
