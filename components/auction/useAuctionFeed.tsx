'use client'

// Live auction feed shared by the big-screen pages (broadcast, presentation).
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useProfiles } from '@/components/auction/AnalystGraphics'
import { normName } from '@/lib/playerProfiles'
import { availabilityOf, type Availability } from '@/lib/availability'

export type FeedState = {
  teams: Record<string, { budget: number; players: Array<{ fullName: string; points: number; time: string }> }>
  sold: Record<string, { team: string; points: number; time: string }>
  summary: Record<string, { budget: number; spent: number; remaining: number; count: number; baseFee?: number; players?: number; slotsLeft?: number; maxBid?: number }>
  currentPick?: { fullName: string; time: string } | null
  currentSet?: { no: number; players: string[]; done: string[]; drawnAt: string } | null
  availability?: Availability
}
export type SetPlayer = { name: string; status: 'open' | 'up' | 'sold' | 'unsold'; sale?: { team: string; points: number }; reg: FeedReg | null }
export type FeedReg = { fullName: string; age: string | number | null; playingStyle: string | null; tshirtSize: string | null; photoUrl: string | null; serialNumber?: number }
export type Sale = { name: string; team: string; points: number }

const norm = (s: string) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()
const driveId = (url: string) => url?.match(/drive\.google\.com\/file\/d\/([^/]+)/)?.[1] || url?.match(/[?&]id=([^&]+)/)?.[1] || null
export const photoThumb = (url: string) => (driveId(url) ? `https://drive.google.com/thumbnail?id=${driveId(url)}&sz=w800` : url)
export const initials = (name: string) => name.split(' ').filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase()

/** Polls the auction every 3 s. `celebrate` is true for 8 s after each new sale (not the one on screen at load). */
export function useAuctionFeed() {
  const [state, setState] = useState<FeedState | null>(null)
  const [regs, setRegs] = useState<FeedReg[]>([])
  const [sold, setSold] = useState<Sale | null>(null)
  const [celebrate, setCelebrate] = useState(false)
  const lastKey = useRef('')
  const first = useRef(true)
  const profiles = useProfiles(sold ? `${sold.name}|${sold.team}|${sold.points}` : null)
  const profileByKey = useMemo(() => new Map(profiles.map((p) => [p.key, p])), [profiles])

  useEffect(() => {
    let regsLoaded = false
    const load = async () => {
      try {
        const [s, r] = await Promise.all([
          fetch('/api/auction/state', { cache: 'no-store' }).then((x) => (x.ok ? x.json() : null)),
          regsLoaded ? null : fetch('/api/registrations/sorted', { cache: 'no-store' }).then((x) => (x.ok ? x.json() : null)),
        ])
        if (r?.data) { setRegs(r.data); regsLoaded = true }
        if (!s) return
        setState(s)
        const last = Object.entries<any>(s.sold || {}).sort((a, b) => new Date(b[1].time).getTime() - new Date(a[1].time).getTime())[0]
        const k = last ? `${last[0]}|${last[1].team}|${last[1].points}` : ''
        if (k !== lastKey.current) {
          lastKey.current = k
          setSold(last ? { name: last[0], team: last[1].team, points: last[1].points } : null)
          if (last && !first.current) {
            setCelebrate(true)
            setTimeout(() => setCelebrate(false), 8000)
          }
        }
        first.current = false
      } catch {}
    }
    load()
    const t = setInterval(load, 3000)
    return () => clearInterval(t)
  }, [])

  // ?preview=sold keeps the SOLD screen up for the last sale (for rehearsals and checking the look).
  const [preview, setPreview] = useState(false)
  useEffect(() => setPreview(new URLSearchParams(window.location.search).get('preview') === 'sold'), [])

  const current = state?.currentPick?.fullName || ''
  const info = current ? regs.find((r) => norm(r.fullName) === norm(current)) || null : null
  const age = info ? parseInt(String(info.age ?? ''), 10) : NaN
  const profileOf = (name: string) => profileByKey.get(normName(name))
  const set = useMemo(() => {
    const cs = state?.currentSet
    if (!cs) return null
    const done = new Set(cs.done.map(norm))
    const players: SetPlayer[] = cs.players.map((name) => {
      const key = norm(name)
      const sale = state?.sold?.[key]
      return {
        name,
        status: sale ? 'sold' : key === norm(current) ? 'up' : done.has(key) ? 'unsold' : 'open',
        sale: sale ? { team: sale.team, points: sale.points } : undefined,
        reg: regs.find((r) => norm(r.fullName) === key) || null,
      }
    })
    return { no: cs.no, players, left: players.filter((p) => p.status === 'open').length }
  }, [state, regs, current])
  const availability = availabilityOf(state?.availability, current)
  return { state, regs, current, info, age, sold, celebrate: celebrate || (preview && !!sold), profileOf, set, availability }
}

/** Fits a fixed-size stage (e.g. 1920x1080) to the window; F toggles full screen. */
export function useStage(w: number, h: number, onKey?: (e: KeyboardEvent) => void) {
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / w, window.innerHeight / h))
    fit()
    window.addEventListener('resize', fit)
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return
      if (e.key === 'f' || e.key === 'F') {
        if (document.fullscreenElement) document.exitFullscreen()
        else document.documentElement.requestFullscreen().catch(() => {})
      }
      onKey?.(e)
    }
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('resize', fit); window.removeEventListener('keydown', key) }
  }, [w, h, onKey])
  return scale
}

export function PlayerPhoto({ url, name, size, className = '' }: { url?: string | null; name: string; size: number; className?: string }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [url])
  return (
    <div className={`flex shrink-0 items-center justify-center overflow-hidden ${className}`} style={{ width: size, height: size }}>
      {url && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoThumb(url)} alt="" onError={() => setFailed(true)} className="h-full w-full object-cover" />
      ) : (
        <span className="font-display text-gold" style={{ fontSize: size * 0.4 }}>{initials(name)}</span>
      )}
    </div>
  )
}
