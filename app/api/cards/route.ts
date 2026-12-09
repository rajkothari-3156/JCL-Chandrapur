import { NextResponse } from 'next/server'
import { kv } from '@/lib/kv'
import { getProfiles } from '@/lib/profilesServer'
import { normName } from '@/lib/playerProfiles'
import { slugFor } from '@/lib/cardData'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Players with a card worth sharing: sold (newest first), then retained/owners. */
export async function GET(req: Request) {
  const [profiles, state] = await Promise.all([getProfiles(req), kv.get('auction:state:v1')])
  const byKey = new Map(profiles.map((p) => [p.key, p]))
  const sold = Object.entries<any>(state?.sold || {})
    .sort((a, b) => +new Date(b[1].time) - +new Date(a[1].time))
    .map(([k, s]) => ({ name: byKey.get(normName(k))?.fullName || k, team: s.team, price: s.points, status: 'sold' }))
  const kept = [
    ...Object.entries<any>(state?.retentions || {}).flatMap(([team, list]) => (list || []).map((r: any) => ({ name: r.fullName, team, price: null, status: 'retained' }))),
    ...Object.entries<any>(state?.owners || {}).map(([team, o]) => ({ name: o?.name, team, price: null, status: 'owner' })),
  ].filter((x) => x.name)
  const all = [...sold, ...kept].map((x) => ({ ...x, slug: slugFor(x.name) }))
  return NextResponse.json({ data: all })
}
