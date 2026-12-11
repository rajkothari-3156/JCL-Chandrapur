import { NextResponse } from 'next/server'
import { kv } from '@/lib/kv'
import { cached } from '@/lib/cache'
import { currentFan } from '@/lib/fans'
import { getProfiles } from '@/lib/profilesServer'
import { normKey } from '@/lib/auctionRules'
import { bulkCount, bulkScoresFor, cleanPrices, getBulk, MIN_TO_QUALIFY, saveBulk } from '@/lib/bulkPredictions'

const driveThumb = (url: string | null) => {
  const id = url?.match(/drive\.google\.com\/file\/d\/([^/]+)/)?.[1] || url?.match(/[?&]id=([^&]+)/)?.[1]
  return id ? `https://drive.google.com/thumbnail?id=${id}&sz=w400` : url || null
}

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Everyone who will go under the hammer: registered players minus base players and withdrawn players. */
async function pool(req: Request) {
  const [profiles, state] = await Promise.all([getProfiles(req), cached('auctionState', 1500, () => kv.get('auction:state:v1'))])
  const base = new Set(Object.values(state?.retentions || {}).flatMap((rs: any) => (rs || []).map((r: any) => normKey(r.fullName))))
  for (const w of state?.withdrawn || []) base.add(normKey(w.fullName))
  const players = profiles.filter((p) => !base.has(normKey(p.fullName)))
  return { players, state: state || {} }
}

export async function GET(req: Request) {
  const fan = await currentFan(req)
  const { players, state } = await pool(req)
  const [mine, scores, fans] = await Promise.all([fan ? getBulk(fan.phone) : null, fan ? bulkScoresFor(fan.phone) : ({} as Record<string, number>), cached('bulkCount', 10_000, bulkCount)])
  return NextResponse.json({
    locked: Boolean(state.startedAt),
    minToQualify: MIN_TO_QUALIFY,
    fans,
    savedAt: mine?.at || null,
    players: players
      .map((p) => {
        const key = normKey(p.fullName)
        const sale = state.sold?.[key]
        return {
          key,
          name: p.fullName,
          age: p.age,
          role: p.role,
          photoUrl: driveThumb(p.photoUrl),
          seasons: p.seasons.map((s) => ({
            year: s.year,
            team: s.team,
            matches: s.matches,
            runs: s.runs,
            highest: s.highest,
            strikeRate: s.strikeRate,
            sixes: s.sixes,
            wickets: s.wickets,
            overs: s.overs,
            economy: s.economy,
            catches: s.catches,
          })),
          lastAuction: p.lastAuction,
          runs: p.career.runs,
          wickets: p.career.wickets,
          isNew: p.isNew,
          sold: sale ? { team: sale.team, price: sale.points } : null,
          mine: mine?.prices?.[key] ?? null,
          points: key in scores ? scores[key] : null,
        }
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
  })
}

export async function POST(req: Request) {
  const fan = await currentFan(req)
  if (!fan) return NextResponse.json({ error: 'Log in to save predictions' }, { status: 401 })
  const { players, state } = await pool(req)
  if (state.startedAt) return NextResponse.json({ error: 'The auction has started — predictions are locked' }, { status: 409 })
  const body = await req.json().catch(() => ({}))
  const prices = cleanPrices(body?.prices, new Set(players.map((p) => normKey(p.fullName))))
  await saveBulk(fan.phone, { prices, at: new Date().toISOString(), name: fan.name })
  return NextResponse.json({ ok: true, saved: Object.keys(prices).length })
}
