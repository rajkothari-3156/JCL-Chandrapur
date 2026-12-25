// The tournament's running order, and which match is on now. Shared by /match, its API and the OBS overlay.
import { GROUP_FIXTURES, KNOCKOUTS, KNOCKOUT_DAY, TOURNAMENT_DAYS } from '@/lib/season'

export type Fixture = { n: number; title: string; date: string; a?: number; b?: number; note?: string }

/** Matches are played one after another in this order. Group teams are looked up by team number. */
export const MATCHES: Fixture[] = [
  ...GROUP_FIXTURES.map((f) => ({ n: f.matchNumber, title: `Match ${f.matchNumber} · Group ${f.group}`, date: TOURNAMENT_DAYS[f.dayIndex].date, a: f.a, b: f.b })),
  ...KNOCKOUTS.map((k) => ({ n: k.matchNumber, title: k.label, date: KNOCKOUT_DAY.date, note: k.teams })),
]

/** The toss for one match. `winner` is a team name; `show` puts it on the overlay. */
export type Toss = { winner: string; choice: '' | 'bat' | 'bowl'; show: boolean }
export const NO_TOSS: Toss = { winner: '', choice: '', show: false }

/** `picked` holds teams chosen by hand: the knockouts, or a late change to a group match. */
export type MatchDay = { current: number; done: number[]; picked: Record<string, { a?: string; b?: string }>; tosses: Record<string, Toss> }
export const EMPTY_DAY: MatchDay = { current: MATCHES[0].n, done: [], picked: {}, tosses: {} }

export const teamsOf = (m: Fixture, day: MatchDay, byNumber: Record<string, string>) => ({
  a: day.picked[m.n]?.a || (m.a ? byNumber[m.a] || '' : ''),
  b: day.picked[m.n]?.b || (m.b ? byNumber[m.b] || '' : ''),
})

/** The toss line for the overlay; '' until it is switched on, or if the winner is no longer one of the two teams. */
export function tossLine(toss: Toss | undefined, teams: { a: string; b: string }): string {
  if (!toss?.show || !toss.winner || !toss.choice || ![teams.a, teams.b].includes(toss.winner)) return ''
  return `${toss.winner} won the toss and chose to ${toss.choice}`
}

/** Marks match n completed and moves on to the next match in order that isn't completed yet. */
export function completeMatch(day: MatchDay, n: number): MatchDay {
  const done = Array.from(new Set([...day.done, n]))
  if (n !== day.current) return { ...day, done }
  const at = MATCHES.findIndex((m) => m.n === n)
  const next = [...MATCHES.slice(at + 1), ...MATCHES.slice(0, at)].find((m) => !done.includes(m.n))
  return { ...day, done, current: next ? next.n : n }
}

/** Puts match n on screen now. A match that is on again is no longer completed. */
export const showMatch = (day: MatchDay, n: number): MatchDay => ({ ...day, current: n, done: day.done.filter((d) => d !== n) })
