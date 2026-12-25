'use client'

// Full-screen page for the LED wall at the ground: the YouTube live feed, sponsor banners one at a time, or the fantasy top 10.
// Which one shows is set on /match. Sizes follow the window, so it fits a wall of any shape.
import React, { useEffect, useState } from 'react'
import { MEDIA, ROTATING, Tile } from '@/components/auction/SponsorStrip'
import { AUCTION_PARTNER } from '@/components/auction/AuctionPartner'
import FantasyBoard from '@/components/match/FantasyBoard'
import { EMPTY_WALL, Wall } from '@/lib/wall'

const POLL_MS = 2000
const BANNER_MS = 8000

// The same sponsors as the match overlay, Media Partner first.
const BANNERS: Tile[] = [...MEDIA, ...ROTATING.filter((s) => s.name !== AUCTION_PARTNER?.name)]

const toggleFullscreen = () => {
  if (document.fullscreenElement) document.exitFullscreen()
  else document.documentElement.requestFullscreen().catch(() => {})
}

function Banner({ s, on }: { s: Tile; on: boolean }) {
  // The Media Partner's logo is an emblem without its name, so the name goes beside it.
  const emblem = s.group === 'media'
  const detail = s.detail && s.detail !== s.role ? s.detail : ''
  return (
    <div data-banner={on ? 'on' : undefined} aria-hidden={!on} className={`absolute inset-0 flex flex-col bg-white transition-opacity duration-700 ${on ? 'opacity-100' : 'opacity-0'}`}>
      <div className="shrink-0 bg-ink py-[2vmin] text-center font-display text-[9vmin] uppercase leading-none tracking-display text-gold">{s.role}</div>
      <div className="relative min-h-0 flex-1">
        {s.logo && !emblem ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s.logo} alt={s.name} className="absolute inset-[2vmin] h-[calc(100%-4vmin)] w-[calc(100%-4vmin)] object-contain" />
        ) : (
          <div className="flex h-full items-center justify-center gap-[5vmin] px-[5vmin] [@media(max-aspect-ratio:4/3)]:flex-col">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {s.logo && <img src={s.logo} alt="" className="h-[min(52vmin,38vw)] w-[min(52vmin,38vw)] shrink-0 object-contain" />}
            <div className="text-center">
              <div className={`font-display uppercase leading-none tracking-display text-ink ${s.name.length > 24 ? 'text-[min(20vmin,11vw)]' : 'text-[min(25vmin,14vw)]'}`}>{s.name}</div>
              {detail && <div className="mt-[3vmin] text-[8vmin] font-semibold leading-tight text-gray-600">{detail}</div>}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function WallPage() {
  const [wall, setWall] = useState<Wall>(EMPTY_WALL)
  const [at, setAt] = useState(0)
  const live = wall.mode === 'live' && !!wall.video
  const fantasy = wall.mode === 'fantasy'

  // Follow the choice made on /match. If a check fails, keep showing what is on.
  useEffect(() => {
    let stopped = false
    const check = async () => {
      try {
        const res = await fetch('/api/match/wall', { cache: 'no-store' })
        if (!res.ok) return
        const w: Wall = await res.json()
        if (!stopped) setWall((p) => (p.mode === w.mode && p.video === w.video && p.reload === w.reload ? p : w))
      } catch {}
    }
    check()
    const t = setInterval(check, POLL_MS)
    return () => { stopped = true; clearInterval(t) }
  }, [])

  // The slideshow pauses while something else is on and carries on from the same sponsor, so nobody is skipped.
  useEffect(() => {
    if (live || fantasy) return
    const t = setInterval(() => setAt((i) => (i + 1) % BANNERS.length), BANNER_MS)
    return () => clearInterval(t)
  }, [live, fantasy])

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey) toggleFullscreen() }
    window.addEventListener('keydown', key)
    // Keep the computer driving the wall from switching its display off.
    const awake = () => { if (document.visibilityState === 'visible') (navigator as any).wakeLock?.request('screen').catch(() => {}) }
    awake()
    document.addEventListener('visibilitychange', awake)
    return () => { window.removeEventListener('keydown', key); document.removeEventListener('visibilitychange', awake) }
  }, [])

  return (
    <div className="fixed inset-0 cursor-none overflow-hidden bg-black">
      {/* The video stays loaded behind the banners, so switching back to it is immediate. Browsers only autoplay muted video. */}
      {wall.video && (
        <iframe
          key={`${wall.video}-${wall.reload}`}
          title="Live match"
          className="absolute inset-0 h-full w-full border-0"
          src={`https://www.youtube.com/embed/${wall.video}?autoplay=1&mute=1&controls=0&playsinline=1&rel=0&iv_load_policy=3&disablekb=1`}
          allow="autoplay; encrypted-media; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      )}
      <div className={`absolute inset-0 transition-opacity duration-700 ${live ? 'opacity-0' : 'opacity-100'}`}>
        {BANNERS.map((s, i) => <Banner key={s.name} s={s} on={i === at} />)}
      </div>
      <div className={`absolute inset-0 transition-opacity duration-700 ${fantasy ? 'opacity-100' : 'opacity-0'}`}><FantasyBoard on={fantasy} /></div>
      {/* Covers the player so a stray click can't pause it. Double-click or F switches full screen. */}
      <div className="absolute inset-0" onDoubleClick={toggleFullscreen} />
    </div>
  )
}
