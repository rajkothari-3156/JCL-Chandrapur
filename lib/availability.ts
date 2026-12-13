// Player availability notes for the auction (from the team WhatsApp roll-call).
// Shown on the desk, the presentation screen and the OBS overlay for the player on the block.
// The desk can edit them; once edited, the full list lives in the auction state in KV.
import { normKey } from '@/lib/auctionRules'

export type AvailabilityNote = { fullName: string; text: string; time?: string }
export type Availability = Record<string, AvailabilityNote>
export type AvailabilityTone = 'ok' | 'partial' | 'out'

const ALL = 'Available for practice & tournament matches'

/** First roll-call (Dec 2026). Names as registered. */
const SEED: Array<[string, string]> = [
  ['Priyanshu Khajanchi', ALL],
  ['Rahul Gandhi', ALL],
  ['Rahul Kothari', ALL],
  ['RAJIV KHAJANCHI', ALL],
  ['RISHAB SAKLECHA', ALL],
  ['Ritesh Ashok Sanghavi', ALL],
  ['Rohan Dinesh Banthia', ALL],
  ['Roshan Jain', ALL],
  ['Raj Kothari', 'Available for practice on 22nd & 23rd · then available from 25th December, 8 PM'],
  ['Shantikumar Shubhash Ji Dugad', ALL],
  ['Shashank Jain', ALL],
  ['Shreyans Kothari', ALL],
  ['Siddharth Chopda', ALL],
  ['Siddharth Jain', ALL],
  ['Sushil puglia', ALL],
  ['Suyash Kothari', ALL],
  ['Tanay Abhijit Puglia', ALL],
  ['Tarun Jain', ALL],
  ['Shreyas Surana', 'Not available for practice matches · available for tournament matches'],
  ['Siddhu Puglia', 'Not available 21st & 22nd · 23rd 50-50 · available 24th onwards'],
  ['Tanish Chordiya', '50-50 for all matches · to confirm'],
]

/** Notes added after the first list went live. Each batch is merged once (key not already there), then the desk owns them. */
export const SEED_UPDATES: Array<Array<[string, string]>> = [
  [
    ['TEJAS RAJESH JI JAIN', 'Back injury · can bowl, cannot field'],
    ['Dhawal Pankaj Jain', 'Not available for practice matches · available for tournament matches'],
  ],
]
export const SEED_VERSION = 1 + SEED_UPDATES.length

/** Merge the batches newer than `version` into stored notes without touching notes already there. */
export function applySeedUpdates(stored: Availability, version: number): Availability {
  const out = { ...stored }
  SEED_UPDATES.forEach((batch, i) => {
    if (version >= i + 2) return
    for (const [fullName, text] of batch) {
      const key = normKey(fullName)
      if (!out[key]) out[key] = { fullName, text }
    }
  })
  return out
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
