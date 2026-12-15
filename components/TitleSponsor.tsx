// Title Sponsor branding (JCL Season 4), shared by the website and the big screens.
import React from 'react'
import { SPONSOR_GROUPS } from '@/lib/sponsors'

export const TITLE_SPONSOR = SPONSOR_GROUPS.find((g) => g.id === 'title')?.sponsors[0] || null

/** Big-screen card: "Title sponsor" and the round logo, on white (pairs with AuctionPartnerBadge). */
export function TitleSponsorBadge({ logo = 120, label = 22 }: { logo?: number; label?: number }) {
  if (!TITLE_SPONSOR?.logo) return null
  return (
    <div className="flex items-center gap-4 rounded-3xl bg-white px-5 py-2 shadow-xl">
      <span className="font-bold uppercase leading-tight tracking-wider text-gray-700" style={{ fontSize: label }}>
        Title<br />sponsor
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={TITLE_SPONSOR.logo} alt={TITLE_SPONSOR.name} className="rounded-full object-contain" style={{ width: logo, height: logo }} />
    </div>
  )
}

/** Website line: "Presented by" + logo + name. */
export function PresentedBy({ size = 44, className = '' }: { size?: number; className?: string }) {
  if (!TITLE_SPONSOR?.logo) return null
  return (
    <a href="/sponsors" className={`inline-flex items-center gap-3 rounded-full border border-line bg-surface/70 py-1 pl-1 pr-4 hover:border-gold/60 ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={TITLE_SPONSOR.logo} alt="" className="rounded-full bg-white object-contain" style={{ width: size, height: size }} />
      <span className="leading-tight">
        <span className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">Title sponsor</span>
        <span className="block text-sm font-semibold text-fg">{TITLE_SPONSOR.name}</span>
      </span>
    </a>
  )
}
