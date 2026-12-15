'use client'

// Transparent JCL overlay for live match streams. Add it in OBS as a Browser source (1920x1080) on top
// of the camera; the CricHeroes score overlay goes in as its own Browser source. This page keeps the
// bottom of the frame clear for the CricHeroes ticker (use ?edge=bottom if that ticker sits at the top).
// Settings come from the URL, built on /match: a, b (team names), title, edge, guide.
import React, { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import TeamLogo from '@/components/TeamLogo'
import { useStage } from '@/components/auction/useAuctionFeed'
import { MEDIA, ROTATING, SponsorTile, TITLE, Tile } from '@/components/auction/SponsorStrip'
import { AUCTION_PARTNER } from '@/components/auction/AuctionPartner'

const W = 1920
const H = 1080
const ROTATE_MS = 7000

// Match streams rotate every non-media sponsor except the auction-only partner.
const MATCH_ROTATION: Tile[] = ROTATING.filter((s) => s.name !== AUCTION_PARTNER?.name)

function useRotation<T>(list: T[], ms: number) {
  const [i, setI] = useState(0)
  const [show, setShow] = useState(true)
  useEffect(() => {
    if (list.length < 2) return
    const t = setInterval(() => {
      setShow(false)
      setTimeout(() => { setI((n) => (n + 1) % list.length); setShow(true) }, 400)
    }, ms)
    return () => clearInterval(t)
  }, [list.length, ms])
  return { item: list[i], show }
}

function Overlay() {
  const q = useSearchParams()
  const a = q.get('a') || ''
  const b = q.get('b') || ''
  const title = q.get('title') || ''
  const bottom = q.get('edge') === 'bottom'
  const guide = q.get('guide') === '1'
  const scale = useStage(W, H)
  const { item: sponsor, show } = useRotation(MATCH_ROTATION, ROTATE_MS)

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

  const edge = bottom ? 'bottom-8' : 'top-8'
  return (
    <div className="fixed inset-0 overflow-hidden">
      <div className="absolute left-1/2 top-1/2" style={{ width: W, height: H, transform: `translate(-50%, -50%) scale(${scale})` }}>
        {/* Match bug */}
        <div className={`absolute left-8 ${edge} flex items-stretch overflow-hidden rounded-2xl border border-line bg-ink/90 shadow-2xl`}>
          <div className="flex flex-col items-center justify-center bg-surface-2 px-6 py-3">
            <div className="font-display text-[52px] leading-none tracking-display text-gold">JCL 2026</div>
            <div className="mt-1 flex items-center gap-2 text-[18px] font-bold uppercase tracking-[0.2em] text-red-400">
              <span className="h-3 w-3 animate-pulse rounded-full bg-red-500" /> Live
            </div>
          </div>
          {(a || b) && (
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

        {/* Sponsors: Media Partner fixed, the rest rotating */}
        <div className={`absolute right-8 ${edge} flex gap-3`}>
          {TITLE.map((s) => (
            <div key={s.name} className="w-[220px]"><SponsorTile s={s} h={118} /></div>
          ))}
          {MEDIA.map((s) => (
            <div key={s.name} className="w-[400px]"><SponsorTile s={s} h={118} repeat={3} /></div>
          ))}
          {sponsor && (
            <div className={`w-[300px] transition-opacity duration-500 ${show ? 'opacity-100' : 'opacity-0'}`}>
              <SponsorTile s={sponsor} h={118} />
            </div>
          )}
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
