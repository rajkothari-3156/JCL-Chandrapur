import { NextResponse } from 'next/server'
import { kv } from '@/lib/kv'
import { getProfiles } from '@/lib/profilesServer'
import { normKey } from '@/lib/auctionRules'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// The AI fair price stays secret until the hammer falls, so it can't steer the bidding.
export async function GET(req: Request) {
  try {
    const force = new URL(req.url).searchParams.get('refresh') === '1'
    const [profiles, state] = await Promise.all([getProfiles(req, force), kv.get('auction:state:v1')])
    const sold = new Set(Object.keys(state?.sold || {}).map(normKey))
    const data = profiles.map((p) => (sold.has(normKey(p.fullName)) ? p : { ...p, fairPrice: null }))
    return NextResponse.json({ count: data.length, data })
  } catch (e: any) {
    console.error('[profiles]', e)
    return NextResponse.json({ error: 'Failed to build player profiles', details: e?.message }, { status: 500 })
  }
}
