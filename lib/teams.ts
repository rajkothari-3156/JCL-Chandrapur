// Team logos live in public/teams/<slug>.jpg. Teams without a file fall back to initials.

const LOGOS = new Set(['chandralok-warriors', 'rising-knights', 'power-hitters', 'kt-lions', 'parshv-panthers', 'kb-challengers', 'rajwada-royals','falcon-giants'])

export const teamSlug = (name: string) => String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// Older scorecards spell some teams differently.
const ALIASES: Record<string, string> = { 'k-t-lions': 'kt-lions', 'parshav-panthers': 'parshv-panthers', 'royal-rajwada': 'rajwada-royals' }

export const teamLogo = (name: string): string | null => {
  const slug = ALIASES[teamSlug(name)] || teamSlug(name)
  return LOGOS.has(slug) ? `/teams/${slug}.jpg` : null
}

export const teamInitials = (name: string) =>
  String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')

/** JCL 2026 line-up as sent by the organisers (used to prefill team setup after a reset). */
export const SEASON_TEAMS: Array<{ name: string; owner?: { name: string; playing: boolean }; below35: string; plus35: string }> = [
  { name: 'Chandralok Warriors', owner: { name: 'Mayur Bhandari', playing: true }, below35: 'Siddhu Puglia', plus35: 'Mayur Bhandari' },
  { name: 'Rising Knights', below35: 'Ansh Doshi', plus35: 'Dr Yash kumar Jain' },
  { name: 'Power Hitters', below35: 'Madhur Pugliya', plus35: 'Sajan Jain' },
  { name: 'KT Lions', below35: 'Nirav Bohra', plus35: 'PRANAY GANDHI' },
  { name: 'Parshv Panthers', below35: 'Shashank Jain', plus35: 'Varun Chakresh Jain' },
  { name: 'KB Challengers', below35: 'Aayush Puglia', plus35: 'RAJIV KHAJANCHI' },
  { name: 'Falcon Giants', below35: 'Manav Banthia', plus35: 'Ankush Puglia' },
  { name: 'Rajwada Royals', owner: { name: 'Shantikumar Shubhash Ji Dugad', playing: true }, below35: 'Yogesh Chordiya', plus35: 'Shantikumar Shubhash Ji Dugad' },
]
