import { NextResponse } from 'next/server'
import { adminCookie, checkCredentials, clearAdminCookie, isAdmin } from '@/lib/adminAuth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  return NextResponse.json({ admin: isAdmin(req) })
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  if (body?.action === 'logout') {
    const res = NextResponse.json({ admin: false })
    res.headers.set('Set-Cookie', clearAdminCookie())
    return res
  }
  // small fixed delay to slow down password guessing
  await new Promise((r) => setTimeout(r, 400))
  if (!checkCredentials(body?.user, body?.pass)) return NextResponse.json({ error: 'Invalid username or password' }, { status: 401 })
  const res = NextResponse.json({ admin: true })
  res.headers.set('Set-Cookie', adminCookie())
  return res
}
