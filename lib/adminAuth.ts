// Server-side auction admin login. Credentials come from env (AUCTION_ADMIN_USER / AUCTION_ADMIN_PASSWORD);
// a successful login sets an httpOnly cookie holding an HMAC of the credentials, so changing the password
// logs everyone out. Every write to the auction APIs must pass `requireAdmin`.

import { createHmac, timingSafeEqual } from 'crypto'
import { NextResponse } from 'next/server'

export const ADMIN_COOKIE = 'jcl_admin'
const user = () => process.env.AUCTION_ADMIN_USER || 'admin'
const pass = () => process.env.AUCTION_ADMIN_PASSWORD || ''

const token = () => createHmac('sha256', `${user()}:${pass()}`).update('jcl-auction-admin-v1').digest('hex')
const same = (a: string, b: string) => {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export function checkCredentials(u: unknown, p: unknown) {
  if (!pass()) return false // not configured = nobody can log in
  return same(String(u ?? ''), user()) && same(String(p ?? ''), pass())
}

export const checkPassword = (p: unknown) => !!pass() && same(String(p ?? ''), pass())

export function isAdmin(req: Request) {
  if (!pass()) return false
  const m = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${ADMIN_COOKIE}=([a-f0-9]+)`))
  return !!m && same(m[1], token())
}

/** Returns a 401 response when the caller isn't logged in as admin, otherwise null. */
export function requireAdmin(req: Request) {
  return isAdmin(req) ? null : NextResponse.json({ error: 'Admin login required' }, { status: 401 })
}

export function adminCookie(days = 2) {
  return `${ADMIN_COOKIE}=${token()}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${days * 86400}${process.env.VERCEL ? '; Secure' : ''}`
}
export const clearAdminCookie = () => `${ADMIN_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
