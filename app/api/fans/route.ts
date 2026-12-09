import { NextResponse } from 'next/server'
import { cookieHeader, currentFan, joinFan, loginFan, logoutFan, sessionToken, COOKIE } from '@/lib/fans'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const fan = await currentFan(req)
  return NextResponse.json({ fan: fan ? { name: fan.name, phone: `••••••${fan.phone.slice(-4)}` } : null })
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  if (body?.action === 'logout') {
    await logoutFan(sessionToken(req))
    const res = NextResponse.json({ ok: true })
    res.headers.set('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`)
    return res
  }
  const out = body?.action === 'join' ? await joinFan(body) : body?.action === 'login' ? await loginFan(body) : { error: 'Unknown action', status: 400 }
  if ('error' in out) return NextResponse.json({ error: out.error }, { status: out.status })
  const res = NextResponse.json({ fan: { name: out.fan.name, phone: `••••••${out.fan.phone.slice(-4)}` } })
  res.headers.set('Set-Cookie', cookieHeader(out.token))
  return res
}
