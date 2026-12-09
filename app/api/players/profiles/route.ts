import { NextResponse } from 'next/server'
import { getProfiles } from '@/lib/profilesServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    const force = new URL(req.url).searchParams.get('refresh') === '1'
    const profiles = await getProfiles(req, force)
    return NextResponse.json({ count: profiles.length, data: profiles })
  } catch (e: any) {
    console.error('[profiles]', e)
    return NextResponse.json({ error: 'Failed to build player profiles', details: e?.message }, { status: 500 })
  }
}
