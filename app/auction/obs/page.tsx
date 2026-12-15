'use client'

// Full broadcast scene for the auction: camera + live auction panel + sponsor strips.
// Open full screen on the streaming laptop (press F). Press C for camera settings.
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { StealMeter } from '@/components/auction/AnalystGraphics'
import { BOTTOM_SET, MEDIA, SponsorStrip, SponsorTile, TITLE, TOP_SET } from '@/components/auction/SponsorStrip'
import { PlayerPhoto, useAuctionFeed, useStage } from '@/components/auction/useAuctionFeed'
import { AvailabilityNote } from '@/components/auction/AvailabilityNote'
import TeamLogo from '@/components/TeamLogo'
import { SoldBackdrop } from '@/components/auction/AuctionPartner'
import { verdict } from '@/lib/playerProfiles'
import { SetStrip } from '@/components/auction/SetBoard'

const W = 1920
const H = 1080
const TOP = 190
const BOTTOM = 170
const PANEL = 620

// ---------- Camera ----------
function Camera({ showControls }: { showControls: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [deviceId, setDeviceId] = useState<string>('')
  const [error, setError] = useState<string | null>(null)
  const [mirror, setMirror] = useState(false)

  useEffect(() => {
    setDeviceId(localStorage.getItem('jcl:broadcast-camera') || '')
    setMirror(localStorage.getItem('jcl:broadcast-mirror') === '1')
  }, [])

  useEffect(() => {
    let stream: MediaStream | null = null
    let cancelled = false
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: deviceId ? { exact: deviceId } : undefined, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        })
        if (cancelled) return stream.getTracks().forEach((t) => t.stop())
        if (ref.current) ref.current.srcObject = stream
        setError(null)
        setDevices((await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'))
      } catch (e: any) {
        setError(e?.name === 'NotAllowedError' ? 'Camera permission blocked – allow it in the address bar.' : e?.message || 'No camera found')
      }
    })()
    return () => {
      cancelled = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [deviceId])

  return (
    <div className="relative h-full w-full overflow-hidden bg-black">
      <video ref={ref} autoPlay playsInline muted className="h-full w-full object-cover" style={mirror ? { transform: 'scaleX(-1)' } : undefined} />
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-surface-2 to-ink text-center">
          <div className="font-display text-[90px] tracking-display text-gold">JCL 2026</div>
          <div className="text-[28px] text-white/70">{error}</div>
        </div>
      )}
      {showControls && (
        <div className="absolute left-4 top-4 flex items-center gap-3 rounded-xl bg-black/80 p-3 text-[20px] text-white">
          <span>Camera</span>
          <select
            className="rounded bg-white px-2 py-1 text-black"
            value={deviceId}
            onChange={(e) => { setDeviceId(e.target.value); localStorage.setItem('jcl:broadcast-camera', e.target.value) }}
          >
            <option value="">Default</option>
            {devices.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>)}
          </select>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={mirror} onChange={(e) => { setMirror(e.target.checked); localStorage.setItem('jcl:broadcast-mirror', e.target.checked ? '1' : '0') }} />
            Mirror
          </label>
          <span className="text-white/60">F = full screen · C = hide</span>
        </div>
      )}
    </div>
  )
}

// ---------- Page ----------
export default function BroadcastPage() {
  const { state, current, info, age, sold, celebrate, profileOf, set, availability } = useAuctionFeed()
  const [controls, setControls] = useState(true)
  const onKey = useCallback((e: KeyboardEvent) => { if (e.key === 'c' || e.key === 'C') setControls((c) => !c) }, [])
  const scale = useStage(W, H, onKey)
  useEffect(() => { const t = setTimeout(() => setControls(false), 15000); return () => clearTimeout(t) }, [])
  const soldProfile = sold ? profileOf(sold.name) : undefined
  const teams = Object.entries(state?.summary || {})

  return (
    <div className="fixed inset-0 overflow-hidden bg-black" style={{ cursor: controls ? 'auto' : 'none' }}>
      <div className="absolute left-1/2 top-1/2 origin-center" style={{ width: W, height: H, transform: `translate(-50%, -50%) scale(${scale})` }}>
        <div className="flex h-full w-full flex-col bg-ink">
          {/* Top sponsors */}
          <div className="flex gap-3 p-3" style={{ height: TOP }}>
            {TITLE.length > 0 ? (
              <div className="flex w-[300px] shrink-0">
                <SponsorTile s={TITLE[0]} h={TOP - 24} big />
              </div>
            ) : (
              <div className="flex w-[260px] shrink-0 flex-col items-center justify-center rounded-xl border border-line bg-surface">
                <div className="font-display text-[64px] leading-none tracking-display text-gold">JCL</div>
                <div className="text-[22px] font-bold tracking-[0.3em] text-white">AUCTION 2026</div>
              </div>
            )}
            <SponsorStrip list={TOP_SET} count={5} h={TOP - 24} />
          </div>

          {/* Camera + live panel */}
          <div className="flex min-h-0 flex-1">
            <div className="relative min-w-0 flex-1">
              <Camera showControls={controls} />
              {set && <SetStrip set={set} height={88} label={18} name={21} className="absolute inset-x-3 bottom-3 rounded-2xl bg-ink/70 px-2 backdrop-blur" />}
            </div>
            <div className="flex shrink-0 flex-col gap-3 border-l border-line bg-surface p-4" style={{ width: PANEL }}>
              <div className="shrink-0 text-center">
                <div className="font-display text-[40px] leading-none tracking-display text-white">JCL AUCTION 2026</div>
                <div className="mt-1 flex items-center justify-center gap-2 text-[20px] font-bold text-red-400">
                  <span className="inline-block h-3 w-3 animate-pulse rounded-full bg-red-500" /> LIVE
                </div>
              </div>

              <div className="rounded-2xl border-2 border-gold bg-surface-2 p-3 text-center text-fg">
                <div className="text-[18px] font-bold uppercase tracking-widest text-gold">Current player</div>
                {current ? (
                  <div className="mt-2 flex items-center gap-3 text-left">
                    <PlayerPhoto url={info?.photoUrl} name={current} size={150} className="rounded-xl border-4 border-gold bg-black/30" />
                    <div className="min-w-0 flex-1">
                      <div className={`truncate text-[30px] font-bold leading-tight ${age >= 35 ? 'text-gold' : ''}`}>{current}</div>
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        {[
                          ['Serial', info?.serialNumber ?? '–'],
                          ['Age', Number.isFinite(age) ? age : '–'],
                          ['Style', info?.playingStyle || '–'],
                          ['T-shirt', info?.tshirtSize || '–'],
                        ].map(([k, v]) => (
                          <div key={String(k)} className="flex items-baseline justify-between gap-2 rounded-lg bg-surface-3 px-2 py-1">
                            <span className="text-[14px] text-muted">{k}</span>
                            <span className="truncate text-[19px] font-bold">{v}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-8 text-[26px] text-muted">Next player coming up…</div>
                )}
                {current && (
                  <AvailabilityNote note={availability} className="mt-2 px-3 py-1.5 text-left text-[19px] font-semibold leading-snug" dot={12} />
                )}
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-brand/60 bg-surface-2 p-3 text-fg">
                {sold ? (
                  <>
                    <TeamLogo name={sold.team} size={64} className="rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] font-bold uppercase tracking-widest text-brand-soft">Last sold</div>
                      <div className="truncate text-[24px] font-bold">{soldProfile?.fullName || sold.name}</div>
                      <div className="text-[17px] text-muted">{sold.team}</div>
                    </div>
                    <div className="text-right font-display text-[40px] leading-none text-gold">{sold.points}<div className="text-[14px] font-sans text-muted">points</div></div>
                  </>
                ) : (
                  <div className="w-full text-center text-[20px] text-muted">No player sold yet</div>
                )}
              </div>

              <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-line bg-surface-2 p-3 text-fg">
                <div className="mb-2 flex text-[15px] font-bold uppercase tracking-widest text-muted">
                  <span className="flex-1">Team purses</span><span className="w-20 text-right">Squad</span><span className="w-24 text-right">Left</span>
                </div>
                <div className="grid min-h-0 flex-1 gap-1 overflow-hidden" style={{ gridTemplateRows: `repeat(${Math.max(teams.length, 1)}, minmax(0, 1fr))` }}>
                  {teams.map(([name, s]) => (
                    <div key={name} className="flex min-h-0 items-center gap-2 rounded-lg bg-surface-3 px-2">
                      <TeamLogo name={name} size={24} className="rounded" />
                      <span className="flex-1 truncate text-[19px] font-semibold">{name}</span>
                      <span className="w-20 text-right text-[18px] text-muted">{s.players ?? s.count}</span>
                      <span className="w-24 text-right text-[22px] font-bold text-gold">{s.remaining}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom: media partner fixed, event partners rotating */}
          <div className="flex gap-3 p-3" style={{ height: BOTTOM }}>
            {MEDIA.length > 0 && (
              <div className="flex w-[840px] shrink-0 gap-3">
                {MEDIA.map((s) => <SponsorTile key={s.name} s={s} h={BOTTOM - 24} big named repeat={6} />)}
              </div>
            )}
            <SponsorStrip list={BOTTOM_SET.length ? BOTTOM_SET : TOP_SET} count={MEDIA.length ? 4 : 7} h={BOTTOM - 24} offset={1500} />
          </div>
        </div>

        {/* SOLD celebration */}
        {celebrate && sold && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-ink/95">
            <SoldBackdrop />
            <div className="relative text-center text-white">
              <div className="font-display text-[160px] leading-none tracking-display text-gold drop-shadow-2xl">SOLD!</div>
              <div className="mt-4 text-[64px] font-bold">{soldProfile?.fullName || sold.name}</div>
              <div className="mt-4 flex items-center justify-center gap-5 text-[44px] font-semibold">
                <TeamLogo name={sold.team} size={140} className="rounded-2xl" />
                {sold.team}
              </div>
              <div className="mt-4 font-display text-[90px] text-gold">{sold.points} points</div>
              {soldProfile?.fairPrice != null && (
                <div className="mt-4 flex justify-center">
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
