// Everything a player card needs: profile, auction outcome and verdict. Server-only.

import { kv } from '@/lib/kv'
import { getProfiles } from '@/lib/profilesServer'
import { normName, PlayerProfile, verdict, Verdict } from '@/lib/playerProfiles'
import { teamLogo } from '@/lib/teams'

/** A file from /public as a data URL (the card renderer can't load relative URLs). */
export async function imageDataUrl(req: Request, path: string): Promise<string | null> {
  try {
    const res = await fetch(new URL(path, req.url), { cache: 'force-cache' })
    if (!res.ok) return null
    return `data:image/jpeg;base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`
  } catch {
    return null
  }
}

/** Team logo from /public as a data URL, or null when the team has none. */
export async function teamLogoDataUrl(req: Request, team: string | null): Promise<string | null> {
  const path = team ? teamLogo(team) : null
  if (!path) return null
  try {
    const res = await fetch(new URL(path, req.url), { cache: 'force-cache' })
    if (!res.ok) return null
    return `data:image/jpeg;base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`
  } catch {
    return null
  }
}

export const slugFor = (name: string) => normName(name).replace(/ /g, '-')

export type CardData = {
  profile: PlayerProfile
  status: 'sold' | 'retained' | 'owner' | 'available'
  team: string | null
  price: number | null
  verdict: Verdict | null
}

export async function cardData(req: Request, slug: string): Promise<CardData | null> {
  const profiles = await getProfiles(req)
  const profile = profiles.find((p) => slugFor(p.fullName) === slug)
  if (!profile) return null
  const state = (await kv.get('auction:state:v1')) || {}
  const appKey = profile.fullName.toLowerCase().replace(/\s+/g, ' ').trim()
  const sold = state.sold?.[appKey] || Object.entries<any>(state.sold || {}).find(([k]) => normName(k) === profile.key)?.[1]
  if (sold) return { profile, status: 'sold', team: sold.team, price: sold.points, verdict: verdict(sold.points, profile.fairPrice) }
  for (const [team, list] of Object.entries<any>(state.retentions || {}))
    if ((list || []).some((r: any) => normName(r.fullName) === profile.key)) return { profile, status: 'retained', team, price: null, verdict: null }
  for (const [team, o] of Object.entries<any>(state.owners || {}))
    if (normName(o?.name) === profile.key) return { profile, status: 'owner', team, price: null, verdict: null }
  return { profile, status: 'available', team: null, price: null, verdict: null }
}

const driveId = (url: string) => url.match(/\/file\/d\/([^/]+)/)?.[1] || url.match(/[?&]id=([^&]+)/)?.[1] || null

/** Photo as a data URL so the image renderer never trips on a private or slow link. */
export async function photoDataUrl(url: string | null): Promise<string | null> {
  if (!url) return null
  const id = driveId(url)
  // `-rj` asks Google for JPEG: the Drive thumbnail endpoint serves WebP, which the card renderer can't read.
  const src = id ? `https://lh3.googleusercontent.com/d/${id}=w800-rj` : url
  try {
    const res = await fetch(src, { redirect: 'follow', signal: AbortSignal.timeout(6000) })
    const type = res.headers.get('content-type') || ''
    if (!res.ok || !/^image\/(jpe?g|png|gif)/.test(type)) return null
    const buf = Buffer.from(await res.arrayBuffer())
    return `data:${type.split(';')[0]};base64,${buf.toString('base64')}`
  } catch {
    return null
  }
}

let FONT: ArrayBuffer | null | undefined
/** Bebas Neue (the site's display font) as TTF for the image renderer; null if unavailable. */
export async function displayFont(): Promise<ArrayBuffer | null> {
  if (FONT !== undefined) return FONT
  try {
    // An old user agent makes Google Fonts return TTF, which the renderer needs (it can't read woff2).
    const css = await (await fetch('https://fonts.googleapis.com/css2?family=Bebas+Neue', { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 6.1) AppleWebKit/534.30 (KHTML, like Gecko)' } })).text()
    const url = css.match(/src:\s*url\(([^)]+)\)\s*format\('(?:truetype|opentype)'\)/)?.[1]
    FONT = url ? await (await fetch(url)).arrayBuffer() : null
  } catch {
    FONT = null
  }
  return FONT
}
