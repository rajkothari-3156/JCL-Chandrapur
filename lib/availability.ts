// Player availability notes for the auction (from the team WhatsApp roll-call).
// Shown on the desk, the presentation screen and the OBS overlay for the player on the block.
// The desk can edit them; once edited, the full list lives in the auction state in KV.
import { normKey } from '@/lib/auctionRules'

export type AvailabilityNote = { fullName: string; text: string; time?: string }
export type Availability = Record<string, AvailabilityNote>
export type AvailabilityTone = 'ok' | 'partial' | 'out'

/** First roll-call (Dec 2026): only players with a limit. Names as registered. */
const SEED: Array<[string, string]> = [
  ['Raj Kothari', 'Available for practice on 22nd & 23rd · then available from 25th December, 8 PM'],
  ['Shreyas Surana', 'Not available for practice matches · available for tournament matches'],
  ['Siddhu Puglia', 'Not available 21st & 22nd · 23rd 50-50 · available 24th onwards'],
  ['Tanish Chordiya', '50-50 for all matches · to confirm'],
]

const add = (rows: Array<[string, string]>) => (a: Availability) => {
  const out = { ...a }
  for (const [fullName, text] of rows) {
    const key = normKey(fullName)
    if (!out[key]) out[key] = { fullName, text }
  }
  return out
}

/**
 * Changes made after the first list went live. Each runs once on the stored list (the state keeps
 * the version it has reached), so the desk owns the notes afterwards.
 */
const UPDATES: Array<(a: Availability) => Availability> = [
  add([
    ['TEJAS RAJESH JI JAIN', 'Back injury · can bowl, cannot field'],
    ['Dhawal Pankaj Jain', 'Not available for practice matches · available for tournament matches'],
  ]),
  // Keep only players with a limit: drop "available for everything" notes.
  (a) => Object.fromEntries(Object.entries(a).filter(([, n]) => availabilityTone(n.text) !== 'ok')),
]
export const SEED_VERSION = 1 + UPDATES.length

/** Apply the updates newer than `version` to the stored notes. */
export function applySeedUpdates(stored: Availability, version: number): Availability {
  return UPDATES.reduce((a, fn, i) => (version >= i + 2 ? a : fn(a)), stored)
}

export function seedAvailability(): Availability {
  const out: Availability = {}
  for (const [fullName, text] of SEED) out[normKey(fullName)] = { fullName, text }
  return applySeedUpdates(out, 1)
}

export const availabilityOf = (all: Availability | undefined | null, name: string | null | undefined) =>
  name ? all?.[normKey(name)] : undefined

/** Green when fully available, red when out, amber for anything in between. */
export function availabilityTone(text: string): AvailabilityTone {
  const t = text.toLowerCase()
  if (/^available for practice (&|and|n) tournament/.test(t)) return 'ok'
  if (/^(unavailable|not available)$/.test(t.trim())) return 'out'
  return 'partial'
}
