'use client'

// Transparent JCL overlay for live match streams. Add it in OBS as a Browser source (1920x1080) on top
// of the camera; the CricHeroes score overlay goes in as its own Browser source. This page keeps the
// bottom of the frame clear for the CricHeroes ticker (use ?edge=bottom if that ticker sits at the top).
// The teams and title follow the match that is on (set on /match), so the link never changes. The URL only
// carries layout: edge, guide. A link with its own a, b or title shows those instead.
import React, { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import TeamLogo from '@/components/TeamLogo'
import { useStage } from '@/components/auction/useAuctionFeed'
import { MEDIA, ROTATING, SponsorStrip, SponsorTile, Tile } from '@/components/auction/SponsorStrip'
import { AUCTION_PARTNER } from '@/components/auction/AuctionPartner'

const W = 1920
const H = 1080
const STRIP_H = 118
const ROTATING_TILES = 5
const POLL_MS = 5000

// Match streams rotate every non-media sponsor except the auction-only partner.
const MATCH_ROTATION: Tile[] = ROTATING.filter((s) => s.name !== AUCTION_PARTNER?.name)

function Overlay() {
  const q = useSearchParams()
  const fixed = q.has('a') || q.has('b') || q.has('title')
  const [live, setLive] = useState({ a: '', b: '', title: '' })
  const { a, b, title } = fixed ? { a: q.get('a') || '', b: q.get('b') || '', title: q.get('title') || '' } : live
  const bottom = q.get('edge') === 'bottom'
  const guide = q.get('guide') === '1'
  const scale = useStage(W, H)

  // Follow the match that is on. If a check fails, keep showing the last one.
  useEffect(() => {
    if (fixed) return
    let stopped = false
    const check = async () => {
      try {
        const res = await fetch('/api/match/current', { cache: 'no-store' })
        if (!res.ok) return
        const { a = '', b = '', title = '' } = await res.json()
        if (!stopped) setLive((p) => (p.a === a && p.b === b && p.title === title ? p : { a, b, title }))
      } catch {}
    }
    check()
    const t = setInterval(check, POLL_MS)
    return () => { stopped = true; clearInterval(t) }
  }, [fixed])

  // OBS shows whatever is behind a transparent page, so drop the site background here.
  useEffect(() => {
    const prev = [document.documentElement.style.background, document.body.style.background, document.body.style.backgroundImage, document.documentElement.style.colorScheme]
    // color-scheme: dark makes the browser paint an opaque dark canvas, so switch it off here.
    document.documentElement.style.colorScheme = 'normal'
    document.documentElement.style.background = 'transparent'
    document.body.style.background = 'transparent'
    document.body.style.backgroundImage = 'none'
    return () => { [document.documentElement.style.background, document.body.style.background, document.body.style.backgroundImage, document.documentElement.style.colorScheme] = prev }
  }, [])

  return (
    <div className="fixed inset-0 overflow-hidden">
      <div className="absolute left-1/2 top-1/2" style={{ width: W, height: H, transform: `translate(-50%, -50%) scale(${scale})` }}>
        {/* Match bug */}
        <div className={`absolute left-6 ${bottom ? 'bottom-[154px]' : 'top-[154px]'} flex items-stretch overflow-hidden rounded-2xl border border-line bg-ink/90 shadow-2xl`}>
          <div className="flex flex-col items-center justify-center bg-surface-2 px-6 py-3">
            <div className="font-display text-[52px] leading-none tracking-display text-gold">JCL 2026</div>
            <div className="mt-1 flex items-center gap-2 text-[18px] font-bold uppercase tracking-[0.2em] text-red-400">
              <span className="h-3 w-3 animate-pulse rounded-full bg-red-500" /> Live
            </div>
          </div>
          {(a || b || title) && (
            <div className="flex flex-col justify-center px-6 py-3">
              {title && <div className="text-[18px] font-bold uppercase tracking-[0.2em] text-muted">{title}</div>}
              <div className="mt-1 flex items-center gap-4 text-[32px] font-semibold text-fg">
                {a && <span className="flex items-center gap-3"><TeamLogo name={a} size={46} className="rounded-lg" />{a}</span>}
                {a && b && <span className="font-display text-[30px] text-gold">vs</span>}
                {b && <span className="flex items-center gap-3"><TeamLogo name={b} size={46} className="rounded-lg" />{b}</span>}
              </div>
            </div>
          )}
        </div>

        {/* Sponsors across the full width: Media Partner fixed, the rest rotating five at a time */}
        <div className={`absolute inset-x-6 ${bottom ? 'bottom-6' : 'top-6'} flex gap-3`} style={{ height: STRIP_H }}>
          {MEDIA.map((s) => (
            <div key={s.name} className="w-[420px] shrink-0"><SponsorTile s={s} h={STRIP_H} wordmark nameSize={40} /></div>
          ))}
          <div className="relative min-w-0 flex-1"><SponsorStrip list={MATCH_ROTATION} count={ROTATING_TILES} h={STRIP_H} /></div>
        </div>

        {/* Where the CricHeroes ticker goes, for lining things up in OBS */}
        {guide && (
          <div className={`absolute inset-x-8 ${bottom ? 'top-8' : 'bottom-8'} flex h-[170px] items-center justify-center rounded-xl border-4 border-dashed border-gold/80 text-[32px] font-bold text-gold`}>
            CricHeroes score overlay area
          </div>
        )}
      </div>
    </div>
  )
}

export default function MatchOverlayPage() {
  return (
    <Suspense fallback={null}>
      <Overlay />
    </Suspense>
  )
}
