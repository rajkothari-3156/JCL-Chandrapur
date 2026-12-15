'use client'

// Room presentation for the auction: minimal, very large type for the projector.
// Press F for full screen. Updates by itself from the auction page.
// Before bidding: a welcome screen (Play intro / Start auction), then the rules, then the live board.
// Press R on the live board to show the rules again.
import React, { useEffect, useState } from 'react'
import { RulesScreen, WelcomeScreen } from '@/components/auction/AuctionRulesScreen'
import { settingsOf } from '@/lib/auctionRules'
import { StealMeter } from '@/components/auction/AnalystGraphics'
import { PlayerPhoto, useAuctionFeed, useStage } from '@/components/auction/useAuctionFeed'
import TeamLogo from '@/components/TeamLogo'
import { verdict, type PublicProfile } from '@/lib/playerProfiles'
import { AuctionPartnerBadge, SoldBackdrop } from '@/components/auction/AuctionPartner'
import { SetColumn } from '@/components/auction/SetBoard'
import { AvailabilityNote } from '@/components/auction/AvailabilityNote'
import { TitleSponsorBadge } from '@/components/TitleSponsor'

const W = 1920
const H = 1080

export default function PresentPage() {
  const { state, current, info, age, sold, celebrate, profileOf, set, availability } = useAuctionFeed()
  const scale = useStage(W, H)
  const teams = Object.entries(state?.summary || {})
  const soldCount = Object.keys(state?.sold || {}).length
  const soldProfile = sold ? profileOf(sold.name) : undefined
  const style = info?.playingStyle || ''
  const profile = current ? profileOf(current) : undefined
  // Stage: from ?stage=rules|live (the intro hands over with ?stage=rules); otherwise welcome until
  // the first sale or player is up, then live.
  const [stage, setStage] = useState<'welcome' | 'rules' | 'live' | null>(null)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('stage')
    if (q === 'rules' || q === 'live' || q === 'welcome') setStage(q)
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      if (e.key === 'r' || e.key === 'R') setStage((v) => (v === 'rules' ? 'live' : 'rules'))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const inProgress = soldCount > 0 || Boolean(current)
  const shown = stage ?? (state ? (inProgress ? 'live' : 'welcome') : 'live')
  const go = (v: 'welcome' | 'rules' | 'live') => {
    setStage(v)
    window.history.replaceState(null, '', `/auction/present${v === 'live' ? '?stage=live' : `?stage=${v}`}`)
  }

  return (
    <div className="fixed inset-0 overflow-hidden bg-black">
      <div className="absolute left-1/2 top-1/2" style={{ width: W, height: H, transform: `translate(-50%, -50%) scale(${scale})` }}>
        <div className="flex h-full w-full flex-col bg-[radial-gradient(ellipse_at_top,#14233f_0%,#070b14_70%)] text-white">
          {/* Top bar */}
          <div className="flex h-[170px] items-center justify-between border-b-2 border-gold/40 px-12">
            <div className="font-display text-[64px] leading-none tracking-display">
              JCL <span className="text-gold">AUCTION</span> 2026
            </div>
            <div className="flex items-center gap-8">
              <div className="text-right">
                <div className="text-[22px] uppercase tracking-[0.25em] text-white/60">Sold</div>
                <div className="font-display text-[52px] leading-none text-gold">{soldCount}</div>
              </div>
              <TitleSponsorBadge logo={130} label={24} />
              <AuctionPartnerBadge logo={130} label={24} />
            </div>
          </div>

          <div className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
          {/* Current player */}
          <div className={`flex min-h-0 flex-1 items-center ${set ? 'gap-10 px-10' : 'gap-16 px-16'}`}>
            {current ? (
              <>
                <PlayerPhoto url={info?.photoUrl} name={current} size={set ? 380 : 470} className="shrink-0 rounded-[40px] border-[10px] border-gold bg-white/5 shadow-2xl" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-6">
                    {info?.serialNumber != null && <div className="font-display text-[80px] leading-none text-gold">#{info.serialNumber}</div>}
                    <div className={`min-w-0 truncate font-display leading-none tracking-display ${set ? 'text-[100px]' : 'text-[116px]'}`}>{current}</div>
                  </div>
                  <div className="mt-5 flex flex-wrap gap-4">
                    {Number.isFinite(age) && <Fact label="Age" value={String(age)} />}
                    {style && <Fact label="Plays as" value={style} />}
                    {Number.isFinite(age) && age >= 35 && <div className="flex items-center rounded-3xl bg-gold px-7 font-display text-[56px] text-ink">35+</div>}
                    {profile?.lastAuction && (
                      <Fact
                        label={profile.lastAuction.retained ? `Base player ${profile.lastAuction.year}` : `Sold ${profile.lastAuction.year}`}
                        value={profile.lastAuction.retained ? profile.lastAuction.team : `${profile.lastAuction.price} · ${profile.lastAuction.team}`}
                      />
                    )}
                  </div>
                  <AvailabilityNote note={availability} className="mt-5 w-fit max-w-full px-6 py-3 text-[38px] font-semibold leading-tight" dot={22} />
                  <PlayerStats profile={profile} />
                </div>
              </>
            ) : (
              <div className="w-full text-center">
                <div className="font-display text-[150px] leading-none tracking-display text-white/90">Next player</div>
                <div className="mt-4 text-[48px] text-white/50">coming up…</div>
              </div>
            )}
          </div>

          {/* Last sold: only without a set; the set column already shows each result */}
          {!set && (
          <div className="mx-12 mb-4 flex h-[90px] items-center gap-6 rounded-3xl bg-white/[0.06] px-8">
            <span className="text-[26px] font-bold uppercase tracking-[0.2em] text-white/50">Last sold</span>
            {sold ? (
              <>
                <span className="min-w-0 flex-1 truncate text-[46px] font-bold">{soldProfile?.fullName || sold.name}</span>
                <TeamLogo name={sold.team} size={64} className="rounded-xl" />
                <span className="text-[40px] text-white/80">{sold.team}</span>
                <span className="font-display text-[64px] leading-none text-gold">{sold.points}</span>
              </>
            ) : (
              <span className="text-[40px] text-white/40">No one yet</span>
            )}
          </div>
          )}

          {/* Team purses */}
          <div className="grid h-[200px] gap-3 px-12 pb-8" style={{ gridTemplateColumns: `repeat(${Math.max(teams.length, 1)}, minmax(0, 1fr))` }}>
            {teams.map(([name, s]) => (
              <div key={name} className="flex flex-col items-center justify-center rounded-3xl bg-white/[0.06] px-2 text-center">
                <TeamLogo name={name} size={60} className="rounded-xl" />
                <div className="mt-1 w-full truncate text-[22px] font-semibold text-white/80">{name}</div>
                <div className="font-display text-[56px] leading-none text-gold">{s.remaining}</div>
                <div className="text-[18px] text-white/50">{(() => { const n = s.players ?? s.count; return `${n} player${n === 1 ? '' : 's'}` })()}</div>
              </div>
            ))}
          </div>
          </div>
          {/* The set being auctioned, top to bottom on the right */}
          {set && <SetColumn set={set} />}
          </div>
        </div>

        {shown === 'welcome' && <WelcomeScreen onRules={() => go('rules')} />}
        {shown === 'rules' && <RulesScreen settings={settingsOf(state)} teams={teams.length} budget={Number((Object.values(state?.teams || {})[0] as any)?.budget) || 11000} onBegin={() => go('live')} />}

        {/* SOLD */}
        {celebrate && sold && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-ink/95">
            <SoldBackdrop />
            <div className="absolute bottom-10 left-10"><TitleSponsorBadge logo={130} label={24} /></div>
            <div className="relative text-center text-white">
              <div className="font-display text-[150px] leading-none tracking-display text-gold">SOLD!</div>
              <div className="mt-4 text-[84px] font-bold leading-none">{soldProfile?.fullName || sold.name}</div>
              <div className="mt-6 flex items-center justify-center gap-8 text-[60px] font-semibold">
                <TeamLogo name={sold.team} size={150} className="rounded-3xl" />
                {sold.team}
              </div>
              <div className="mt-4 font-display text-[110px] leading-none text-gold">{sold.points} points</div>
              {soldProfile?.fairPrice != null && (
                <div className="mt-2 flex origin-top scale-110 justify-center">
                  <StealMeter verdict={verdict(sold.points, soldProfile.fairPrice)} price={sold.points} fair={soldProfile.fairPrice} />
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-3xl bg-white/[0.08] px-7 py-3">
      <div className="text-[20px] uppercase tracking-[0.2em] text-white/50">{label}</div>
      <div className="max-w-[560px] truncate font-display text-[56px] leading-none">{value}</div>
    </div>
  )
}

/** JCL career totals and the last three seasons, large enough to read from the back of the room. */
function PlayerStats({ profile }: { profile?: PublicProfile }) {
  if (!profile) return null
  const c = profile.career
  if (!c.matches) {
    return (
      <div className="mt-6 rounded-3xl border-2 border-dashed border-white/20 px-8 py-6 text-[40px] text-white/70">
        {profile.isNew ? 'New to JCL – first season' : 'No JCL match stats yet'}
      </div>
    )
  }
  const tiles: Array<[string, string | number]> = [
    ['Matches', c.matches],
    ['Runs', c.runs],
    ['Best', c.highest],
    ['Sixes', c.sixes],
    ['Wickets', c.wickets],
    ['Catches', c.catches],
  ]
  const seasons = [...profile.seasons].sort((a, b) => b.year - a.year).slice(0, 3)
  return (
    <div className="mt-6">
      <div className="mb-2 text-[20px] font-bold uppercase tracking-[0.25em] text-gold">JCL career</div>
      <div className="grid grid-cols-6 gap-3">
        {tiles.map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-white/[0.08] py-2 text-center">
            <div className="font-display text-[64px] leading-none text-white">{v}</div>
            <div className="text-[18px] uppercase tracking-[0.18em] text-white/50">{k}</div>
          </div>
        ))}
      </div>
      {seasons.length > 0 && (
        <table className="mt-3 w-full text-[26px] tabular-nums">
          <thead>
            <tr className="text-left text-[17px] uppercase tracking-[0.18em] text-white/45">
              <th className="py-1 font-semibold">Season</th>
              <th className="font-semibold">Team</th>
              <th className="text-right font-semibold">M</th>
              <th className="text-right font-semibold">Runs</th>
              <th className="text-right font-semibold">SR</th>
              <th className="text-right font-semibold">Wkts</th>
              <th className="pr-2 text-right font-semibold">Econ</th>
            </tr>
          </thead>
          <tbody>
            {seasons.map((y) => (
              <tr key={y.year} className="border-t border-white/10">
                <td className="py-1 font-bold text-gold">{y.year}</td>
                <td className="max-w-[360px] truncate text-white/85">{y.team || '—'}</td>
                <td className="text-right">{y.matches}</td>
                <td className="text-right">{y.runs}</td>
                <td className="text-right">{y.balls ? Math.round(y.strikeRate) : '—'}</td>
                <td className="text-right">{y.wickets}</td>
                <td className="pr-2 text-right">{y.overs ? y.economy.toFixed(1) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
