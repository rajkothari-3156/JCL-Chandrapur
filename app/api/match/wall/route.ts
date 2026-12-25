import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { kv } from '@/lib/kv'
import { EMPTY_WALL, Wall, youtubeId } from '@/lib/wall'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const KEY = 'jcl:wall'
const read = async (): Promise<Wall> => {
  const raw = await kv.get(KEY)
  return { ...EMPTY_WALL, ...(typeof raw === 'string' ? JSON.parse(raw) : raw) }
}
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

/** What the LED wall shows now. The wall reads this every couple of seconds. */
export async function GET() {
  try {
    return json(await read())
  } catch (e: any) {
    return json({ error: e.message }, 500)
  }
}

export async function POST(req: NextRequest) {
  const denied = requireAdmin(req)
  if (denied) return denied
  try {
    const body = await req.json().catch(() => ({}))
    let wall = await read()
    if (body.action === 'mode' && (body.mode === 'live' || body.mode === 'banners')) wall = { ...wall, mode: body.mode }
    else if (body.action === 'reload') wall = { ...wall, reload: wall.reload + 1 }
    else if (body.action === 'video') {
      const video = youtubeId(String(body.link ?? '').slice(0, 300))
      if (!video) return json({ error: 'That is not a YouTube video link' }, 400)
      wall = { ...wall, video }
    } else return json({ error: 'Unknown action' }, 400)
    await kv.set(KEY, JSON.stringify(wall))
    return json(wall)
  } catch (e: any) {
    return json({ error: e.message }, 500)
  }
}
