// Fan accounts for the prediction game and JCL Fantasy: name + mobile number + 4-digit PIN.
// No OTP by design (decided with the organisers); prizes are verified in person.

import { createHash, randomBytes, timingSafeEqual } from 'crypto'
import { kv } from '@/lib/kv'
import { cached } from '@/lib/cache'

const FANS = 'fans:v1' // hash phone -> { name, pin, createdAt }
const SESSIONS = 'fans:sessions:v1' // hash token -> phone
const FAILS = 'fans:fails:v1' // hash phone -> failed PIN attempts
export const COOKIE = 'jcl_fan'
const MAX_FAILS = 8

export type Fan = { phone: string; name: string }

export const cleanPhone = (p: any) => {
  const d = String(p || '').replace(/\D/g, '')
  return d.length >= 10 ? d.slice(-10) : null
}
const cleanPin = (p: any) => (/^\d{4}$/.test(String(p || '')) ? String(p) : null)
const cleanName = (n: any) => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 40)

const hashPin = (phone: string, pin: string) =>
  createHash('sha256').update(`${phone}:${pin}:${process.env.FAN_PIN_SALT || 'jcl-2026-fans'}`).digest('hex')

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

async function newSession(phone: string) {
  const token = randomBytes(24).toString('hex')
  await kv.hset(SESSIONS, token, phone)
  return token
}

export async function joinFan(body: any): Promise<{ token: string; fan: Fan } | { error: string; status: number }> {
  const name = cleanName(body?.name)
  const phone = cleanPhone(body?.phone)
  const pin = cleanPin(body?.pin)
  if (name.length < 2) return { error: 'Please enter your name', status: 400 }
  if (!phone) return { error: 'Enter a 10-digit mobile number', status: 400 }
  if (!pin) return { error: 'PIN must be 4 digits', status: 400 }
  if (await kv.hget(FANS, phone)) return { error: 'This number is already registered — log in with your PIN', status: 409 }
  await kv.hset(FANS, phone, { name, pin: hashPin(phone, pin), createdAt: new Date().toISOString() })
  return { token: await newSession(phone), fan: { phone, name } }
}

export async function loginFan(body: any): Promise<{ token: string; fan: Fan } | { error: string; status: number }> {
  const phone = cleanPhone(body?.phone)
  const pin = cleanPin(body?.pin)
  if (!phone || !pin) return { error: 'Enter your mobile number and 4-digit PIN', status: 400 }
  const rec = await kv.hget(FANS, phone)
  if (!rec) return { error: 'No account for this number — join first', status: 404 }
  const fails = Number(await kv.hget(FAILS, phone)) || 0
  if (fails >= MAX_FAILS) return { error: 'Too many wrong PINs. Ask the JCL desk to reset it.', status: 429 }
  if (!same(rec.pin, hashPin(phone, pin))) {
    await kv.hincrby(FAILS, phone, 1)
    return { error: 'Wrong PIN', status: 401 }
  }
  await kv.hdel(FAILS, phone)
  return { token: await newSession(phone), fan: { phone, name: rec.name } }
}

export async function logoutFan(token: string | undefined) {
  if (token) await kv.hdel(SESSIONS, token)
}

function tokenFrom(req: Request) {
  const m = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]+)`))
  return m?.[1]
}

export async function currentFan(req: Request): Promise<Fan | null> {
  const token = tokenFrom(req)
  if (!token) return null
  // sessions change rarely; a short per-instance cache saves two lookups on every poll
  return cached(`fan:${token}`, 30_000, async () => {
    const phone = await kv.hget(SESSIONS, token)
    if (!phone) return null
    const rec = await kv.hget(FANS, String(phone))
    return rec ? { phone: String(phone), name: rec.name } : null
  })
}

export const sessionToken = tokenFrom

/** Display names for leaderboards (never exposes phone numbers or PIN hashes). */
export async function fanNames(): Promise<Record<string, string>> {
  const all = await kv.hgetall(FANS)
  return Object.fromEntries(Object.entries(all).map(([phone, r]: [string, any]) => [phone, r?.name || 'Fan']))
}

export function cookieHeader(token: string, maxAgeDays = 120) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeDays * 86400}${process.env.VERCEL ? '; Secure' : ''}`
}

/** Admin view: every fan account with join date and how many devices are logged in. */
export async function listFans() {
  const [fans, sessions] = await Promise.all([kv.hgetall(FANS), kv.hgetall(SESSIONS)])
  const devices: Record<string, number> = {}
  for (const phone of Object.values(sessions)) devices[String(phone)] = (devices[String(phone)] || 0) + 1
  return Object.entries(fans).map(([phone, r]: [string, any]) => ({
    phone,
    name: r?.name || 'Fan',
    joinedAt: r?.createdAt || null,
    devices: devices[phone] || 0,
  }))
}
