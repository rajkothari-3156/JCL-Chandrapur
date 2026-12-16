'use client'

// Projector screens shown before bidding starts: a welcome screen (Play intro / Start auction) and the
// auction rules in very large type. Short, bold points; the auctioneer explains each in their own words.
import { Gavel, Play } from 'lucide-react'
import { AuctionPartnerBadge } from '@/components/auction/AuctionPartner'
import type { AuctionSettings } from '@/lib/auctionRules'
import { TitleSponsorBadge } from '@/components/TitleSponsor'

export function WelcomeScreen({ onRules }: { onRules: () => void }) {
  return (
    <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_top,#14233f_0%,#070b14_70%)] text-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/jcl-logo.jpg" alt="JCL" className="absolute left-10 top-6 w-[300px] mix-blend-screen [mask-image:radial-gradient(ellipse_at_center,#000_58%,transparent_74%)]" />
      <div className="absolute right-12 top-10 flex flex-col items-end gap-4">
        <TitleSponsorBadge logo={130} label={24} />
        <AuctionPartnerBadge logo={130} label={24} />
      </div>
      <div className="text-[40px] font-bold uppercase tracking-[0.4em] text-white/60">Jain Cricket League</div>
      <div className="mt-4 font-display text-[230px] leading-[0.9] tracking-display">
        PLAYER <span className="text-gold">AUCTION</span>
      </div>
      <div className="font-display text-[120px] leading-none text-white/80">2026</div>
      <div className="mt-20 flex gap-10">
        <a href="/auction/intro?from=present" className="flex items-center gap-5 rounded-[32px] border-4 border-white/30 px-14 py-8 text-[52px] font-bold hover:bg-white/10">
          <Play className="h-14 w-14" /> Play intro
        </a>
        <button onClick={onRules} className="flex items-center gap-5 rounded-[32px] bg-gold px-14 py-8 text-[52px] font-bold text-ink hover:brightness-110">
          <Gavel className="h-14 w-14" /> Start auction
        </button>
      </div>
    </div>
  )
}

export function RulesScreen({ settings, teams, budget, onBegin }: { settings: AuctionSettings; teams: number; budget: number; onBegin: () => void }) {
  const s = settings
  const rules: Array<[string, string]> = [
    [`${teams || 8} teams`, `${budget.toLocaleString('en-IN')} points each`],
    [`Squad of ${s.squadSize}+`, `2 base players already in · buy at least ${s.squadSize - 2}`],
    ['Base players', `1 under 35 – ${s.feeBelow35.toLocaleString('en-IN')} · 1 aged 35+ – ${s.fee35.toLocaleString('en-IN')}`],
    ['Players come in sets', 'Drawn at random'],
    [`Opening bid ${s.minBid}`, 'Then 100 · 200 · 300 …'],
    [`Keep ${s.minBid} aside`, 'For every empty slot in your squad'],
    ['Unsold?', 'Back in the unsold round at the end'],
  ]
  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-[radial-gradient(ellipse_at_top,#14233f_0%,#070b14_70%)] px-24 pb-14 pt-12 text-white">
      <div className="flex items-center justify-between">
        <div className="font-display text-[110px] leading-none tracking-display">
          AUCTION <span className="text-gold">RULES</span>
        </div>
        <div className="flex gap-4">
          <TitleSponsorBadge logo={110} label={22} />
          <AuctionPartnerBadge logo={110} label={22} />
        </div>
      </div>
      <div className="mt-14 grid flex-1 grid-flow-col grid-cols-2 grid-rows-4 content-start gap-x-16 gap-y-14">
        {rules.map(([big, small], i) => (
          <div key={big} className="flex items-center gap-10">
            <div className="flex h-[110px] w-[110px] shrink-0 items-center justify-center rounded-3xl bg-gold font-display text-[80px] leading-none text-ink">{i + 1}</div>
            <div className="min-w-0">
              <div className="font-display text-[92px] leading-[0.95] tracking-display">{big}</div>
              <div className="mt-1 text-[40px] font-semibold leading-tight text-white/70">{small}</div>
            </div>
          </div>
        ))}
      </div>
      <button onClick={onBegin} className="absolute bottom-12 right-20 flex items-center gap-4 rounded-[28px] bg-gold px-12 py-6 text-[44px] font-bold text-ink hover:brightness-110">
        <Gavel className="h-12 w-12" /> Let&apos;s begin
      </button>
    </div>
  )
}
