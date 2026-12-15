// JCL 2026 dates, venue and fixture plan, in one place.
// Change dates here; then regenerate the practice and match schedules on /auction/team-numbers.

export const SEASON = 'JCL 2026'
export const VENUE = 'Big Bull Turf, Datala, Chandrapur'

export type Day = { date: string; day: string }

/** Practice nights. Each night has one slot per pair of teams (Group A team vs Group B team). */
export const PRACTICE_DAYS: Day[] = [
  { date: '2026-12-21', day: 'Monday' },
  { date: '2026-12-22', day: 'Tuesday' },
  { date: '2026-12-23', day: 'Wednesday' },
  { date: '2026-12-24', day: 'Thursday' },
]
export const PRACTICE_SLOTS = ['08:00 PM - 09:00 PM', '09:00 PM - 10:00 PM', '10:00 PM - 11:00 PM', '11:00 PM - 12:00 AM']

/** Tournament days. Group matches are played in the order listed, starting at MATCH_START. */
export const TOURNAMENT_DAYS: Day[] = [
  { date: '2026-12-25', day: 'Friday' },
  { date: '2026-12-26', day: 'Saturday' },
  { date: '2026-12-27', day: 'Sunday' },
]
export const MATCH_START = '06:00 PM'

/** Group stage: team numbers 1-4 are Group A, 5-8 Group B. dayIndex points into TOURNAMENT_DAYS. */
export const GROUP_FIXTURES = [
  { matchNumber: 1, dayIndex: 0, group: 'A', a: 1, b: 2 },
  { matchNumber: 2, dayIndex: 0, group: 'B', a: 5, b: 6 },
  { matchNumber: 3, dayIndex: 0, group: 'A', a: 3, b: 4 },
  { matchNumber: 4, dayIndex: 0, group: 'B', a: 7, b: 8 },
  { matchNumber: 5, dayIndex: 0, group: 'A', a: 1, b: 3 },
  { matchNumber: 6, dayIndex: 0, group: 'B', a: 5, b: 7 },
  { matchNumber: 7, dayIndex: 1, group: 'A', a: 2, b: 4 },
  { matchNumber: 8, dayIndex: 1, group: 'B', a: 6, b: 8 },
  { matchNumber: 9, dayIndex: 1, group: 'A', a: 1, b: 4 },
  { matchNumber: 10, dayIndex: 1, group: 'B', a: 5, b: 8 },
  { matchNumber: 11, dayIndex: 1, group: 'A', a: 2, b: 3 },
  { matchNumber: 12, dayIndex: 1, group: 'B', a: 6, b: 7 },
]

/** Knockouts on the last day. */
export const KNOCKOUTS = [
  { matchNumber: 13, label: 'Semi-final 1', teams: 'Group A winner vs Group B runner-up' },
  { matchNumber: 14, label: 'Semi-final 2', teams: 'Group B winner vs Group A runner-up' },
  { matchNumber: 15, label: 'Final', teams: 'Winner SF1 vs Winner SF2' },
]
export const KNOCKOUT_DAY = TOURNAMENT_DAYS[TOURNAMENT_DAYS.length - 1]

/** Practice pairings, one round per night in PRACTICE_DAYS order: over the four nights every Group A team meets every Group B team once.
 *  21 Dec was added later and takes the fourth round, so the 22–24 Dec pairings stay as first published. */
export const PRACTICE_ROUNDS = [
  [[2, 7], [1, 8], [4, 5], [3, 6]],
  [[1, 5], [2, 6], [3, 7], [4, 8]],
  [[3, 8], [4, 7], [1, 6], [2, 5]],
  [[4, 6], [3, 5], [2, 8], [1, 7]],
]

export type TeamColour = { name: string; hex: string; textColor: string }
export const TEAM_COLOURS: TeamColour[] = [
  { name: 'Orange', hex: '#FF6B35', textColor: '#000000' },
  { name: 'Yellow', hex: '#FFD23F', textColor: '#000000' },
  { name: 'Sky Blue', hex: '#87BFEA', textColor: '#000000' },
  { name: 'Navy Blue', hex: '#1B2340', textColor: '#FFFFFF' },
  { name: 'Red', hex: '#DC143C', textColor: '#FFFFFF' },
  { name: 'Black', hex: '#000000', textColor: '#FFFFFF' },
  { name: 'White', hex: '#FFFFFF', textColor: '#000000' },
  { name: 'Light Grey', hex: '#A8A9AD', textColor: '#000000' },
]

export const prettyDate = (iso: string) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
