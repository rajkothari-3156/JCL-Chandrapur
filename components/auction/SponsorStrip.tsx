'use client'

// Rotating sponsor tiles for the big-screen auction pages.
import React, { useEffect, useState } from 'react'
import { SPONSOR_GROUPS, Sponsor } from '@/lib/sponsors'

const ROTATE_MS = 6000

export type Tile = Sponsor & { role: string; group: string }
const ALL: Tile[] = SPONSOR_GROUPS.flatMap((g) => g.sponsors.map((s) => ({ ...s, group: g.id, role: s.detail?.includes('Partner') || s.detail?.includes('Sponsor') ? s.detail! : g.title.replace(/s$/, '') })))
// The media partner stays on screen the whole time; everyone else rotates.
export const MEDIA = ALL.filter((s) => s.group === 'media')
// The title sponsor has its own fixed spot on every screen, so it never rotates.
export const TITLE = ALL.filter((s) => s.group === 'title')
export const ROTATING = ALL.filter((s) => s.group !== 'media' && s.group !== 'title')
// Headline sponsors on top, event partners at the bottom; logos first so the strips look full.
const byLogo = (a: Tile, b: Tile) => Number(!!b.logo) - Number(!!a.logo)
export const TOP_SET = ROTATING.filter((s) => s.role !== 'Event Partner').sort(byLogo)
export const BOTTOM_SET = ROTATING.filter((s) => s.role === 'Event Partner').sort(byLogo)

/** `repeat` lays the logo out that many times side by side; `named` adds the name to the header;
 *  `wordmark` puts one logo on the left with the name in big type beside it (the wide, fixed Media Partner tile);
 *  `nameSize` sets that type's size in px for narrower tiles. */
export function SponsorTile({ s, h, big = false, repeat = 1, named = false, wordmark = false, nameSize }: { s: Tile; h: number; big?: boolean; repeat?: number; named?: boolean; wordmark?: boolean; nameSize?: number }) {
  return (
    <div className="flex h-full flex-1 flex-col overflow-hidden rounded-xl border border-line bg-white shadow-lg" style={{ height: h }}>
      <div className={`bg-ink py-1 text-center font-bold uppercase tracking-wider text-gold ${big ? 'text-[20px]' : 'text-[15px]'}`}>
        {s.role}
        {named && <span className="text-white"> : {s.name}</span>}
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center p-2">
        {s.logo && wordmark ? (
          <div className="flex h-full w-full items-center gap-5 px-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.logo} alt="" className="h-full shrink-0 object-contain" />
            <div className="min-w-0 flex-1 truncate font-display uppercase leading-none tracking-display text-ink" style={{ fontSize: nameSize ?? Math.round(h * 0.52) }}>{s.name}</div>
          </div>
        ) : s.logo && repeat > 1 ? (
          <div className="flex h-full w-full items-center justify-evenly gap-2">
            {Array.from({ length: repeat }, (_, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={s.logo} alt={i ? '' : s.name} className="h-full min-w-0 object-contain" />
            ))}
          </div>
        ) : s.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s.logo} alt={s.name} className="absolute inset-2 h-[calc(100%-16px)] w-[calc(100%-16px)] object-contain" />
        ) : (
          <div className="text-center">
            <div className="font-display leading-none tracking-display text-ink" style={{ fontSize: big ? 72 : s.name.length > 28 ? 26 : s.name.length > 18 ? 30 : s.name.length > 13 ? 34 : 40 }}>{s.name}</div>
            {s.detail && s.detail !== s.role && <div className="mt-1 text-[16px] font-semibold text-gray-600">{s.detail}</div>}
          </div>
        )}
      </div>
    </div>
  )
}

/** Shows `count` tiles from `list`, moving on by one page every ROTATE_MS. */
export function SponsorStrip({ list, count, h, offset = 0 }: { list: Tile[]; count: number; h: number; offset?: number }) {
  const [page, setPage] = useState(0)
  const [fade, setFade] = useState(true)
  useEffect(() => {
    if (list.length <= count) return
    const t = setInterval(() => {
      setFade(false)
      setTimeout(() => { setPage((p) => p + 1); setFade(true) }, 400)
    }, ROTATE_MS + offset)
    return () => clearInterval(t)
  }, [list.length, count, offset])
  if (!list.length) return null
  const shown = Array.from({ length: Math.min(count, list.length) }, (_, i) => list[(page * count + i) % list.length])
  return (
    <div className={`flex h-full w-full gap-3 transition-opacity duration-500 ${fade ? 'opacity-100' : 'opacity-0'}`}>
      {shown.map((s, i) => <SponsorTile key={`${s.name}-${i}`} s={s} h={h} />)}
      {/* Load every logo up front so a tile never shows up blank when the strip rotates to it. */}
      <div aria-hidden className="pointer-events-none absolute h-px w-px overflow-hidden opacity-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {list.filter((s) => s.logo).map((s) => <img key={s.name} src={s.logo} alt="" loading="eager" />)}
      </div>
    </div>
  )
}

