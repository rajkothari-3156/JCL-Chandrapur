// Auction Partner branding for the big-screen auction pages.
import React from 'react'
import { SPONSOR_GROUPS } from '@/lib/sponsors'

export const AUCTION_PARTNER = SPONSOR_GROUPS.flatMap((g) => g.sponsors).find((s) => s.detail === 'Auction Partner') || null

/** White card with "Auction partner" and the logo. */
export function AuctionPartnerBadge({ logo = 120, label = 22 }: { logo?: number; label?: number }) {
  if (!AUCTION_PARTNER?.logo) return null
  return (
    <div className="flex items-center gap-4 rounded-3xl bg-white px-5 py-2 shadow-xl">
      <span className="font-bold uppercase leading-tight tracking-wider text-gray-700" style={{ fontSize: label }}>
        Auction<br />partner
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={AUCTION_PARTNER.badge || AUCTION_PARTNER.logo} alt={AUCTION_PARTNER.name} className="object-contain" style={{ width: logo, height: logo }} />
    </div>
  )
}

/** Full-screen backdrop for the SOLD moment: the partner's logo large behind the text, badge at the bottom. */
export function SoldBackdrop() {
  if (!AUCTION_PARTNER?.logo) return null
  return (
    <>
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={AUCTION_PARTNER.badge || AUCTION_PARTNER.logo} alt="" className="h-[1000px] w-[1000px] rounded-full object-contain opacity-[0.16]" />
      </div>
      <div className="absolute bottom-10 right-10">
        <AuctionPartnerBadge logo={130} label={24} />
      </div>
    </>
  )
}
