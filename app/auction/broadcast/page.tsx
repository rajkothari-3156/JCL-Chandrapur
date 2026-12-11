'use client'

// Full broadcast scene for the auction: camera + live auction panel + sponsor strips.
// Open full screen on the streaming laptop (press F). Press C for camera settings.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { StealMeter, useProfiles } from '@/components/auction/AnalystGraphics'
import TeamLogo from '@/components/TeamLogo'
import { normName, verdict } from '@/lib/playerProfiles'
import { SPONSOR_GROUPS, Sponsor } from '@/lib/sponsors'

type State = {
  teams: Record<string, { budget: number; players: Array<{ fullName: string; points: number; time: string }> }>
  sold: Record<string, { team: string; points: number; time: string }>
  summary: Record<string, { budget: number; spent: number; remaining: number; count: number; baseFee?: number; players?: number; slotsLeft?: number }>
  currentPick?: { fullName: string; time: string } | null
}
type Reg = { fullName: string; age: string | number | null; playingStyle: string | null; tshirtSize: string | null; photoUrl: string | null; serialNumber?: number }

const W = 1920
const H = 1080
const TOP = 190
const BOTTOM = 170
const PANEL = 620
const ROTATE_MS = 6000

const driveId = (url: string) => url?.match(/drive\.google\.com\/file\/d\/([^/]+)/)?.[1] || url?.match(/[?&]id=([^&]+)/)?.[1] || null
const thumb = (url: string) => (driveId(url) ? `https://drive.google.com/thumbnail?id=${driveId(url)}&sz=w400` : url)
const norm = (s: string) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()

// ---------- Sponsors ----------
type Tile = Sponsor & { role: string }
const ALL: Tile[] = SPONSOR_GROUPS.flatMap((g) => g.sponsors.map((s) => ({ ...s, role: s.detail?.includes('Partner') || s.detail?.includes('Sponsor') ? s.detail! : g.title.replace(/s$/, '') })))
const MEDIA = ALL.filter((s) => s.detail === 'Media Partner')
const ROTATING = ALL.filter((s) => s.detail !== 'Media Partner')
// Headline sponsors on top, event partners at the bottom; logos first so the strips look full.
const byLogo = (a: Tile, b: Tile) => Number(!!b.logo) - Number(!!a.logo)
const TOP_SET = ROTATING.filter((s) => s.role !== 'Event Partner').sort(byLogo)
const BOTTOM_SET = ROTATING.filter((s) => s.role === 'Event Partner').sort(byLogo)

function SponsorTile({ s, h }: { s: Tile; h: number }) {
  return (
    <div className="flex h-full flex-1 flex-col overflow-hidden rounded-xl border-2 border-white/80 bg-white shadow-lg" style={{ height: h }}>
      <div className="bg-[#7a1020] py-1 text-center text-[15px] font-bold uppercase tracking-wider text-white">{s.role}</div>
      <div className="relative flex flex-1 items-center justify-center p-2">
        {s.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s.logo} alt={s.name} className="max-h-full max-w-full object-contain" />
        ) : (
          <div className="text-center">
            <div className="font-display text-[40px] leading-none tracking-display text-[#7a1020]">{s.name}</div>
            {s.detail && s.detail !== s.role && <div className="mt-1 text-[16px] font-semibold text-gray-600">{s.detail}</div>}
          </div>
        )}
      </div>
    </div>
  )
}

/** Shows `count` tiles from `list`, moving on by one page every ROTATE_MS. */
function SponsorStrip({ list, count, h, offset = 0 }: { list: Tile[]; count: number; h: number; offset?: number }) {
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
    </div>
  )
}

function PlayerPhoto({ url, name }: { url?: string | null; name: string }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [url])
  return (
    <div className="flex h-[150px] w-[150px] shrink-0 items-center justify-center overflow-hidden rounded-xl border-4 border-gold bg-black/30">
      {url && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={thumb(url)} alt="" onError={() => setFailed(true)} className="h-full w-full object-cover" />
      ) : (
        <span className="font-display text-[60px] text-gold">{name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span>
      )}
    </div>
  )
}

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
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#0b1d3a] to-black text-center">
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
  const [state, setState] = useState<State | null>(null)
  const [regs, setRegs] = useState<Reg[]>([])
  const [scale, setScale] = useState(1)
  const [controls, setControls] = useState(true)
  const [sold, setSold] = useState<{ name: string; team: string; points: number } | null>(null)
  const [celebrate, setCelebrate] = useState(false)
  const lastKey = useRef<string>('')
  const first = useRef(true)
  const profiles = useProfiles(sold ? `${sold.name}|${sold.team}|${sold.points}` : null)
  const profileByKey = useMemo(() => new Map(profiles.map((p) => [p.key, p])), [profiles])

  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / W, window.innerHeight / H))
    fit()
    window.addEventListener('resize', fit)
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return
      if (e.key === 'f' || e.key === 'F') {
        if (document.fullscreenElement) document.exitFullscreen()
        else document.documentElement.requestFullscreen().catch(() => {})
      }
      if (e.key === 'c' || e.key === 'C') setControls((c) => !c)
    }
    window.addEventListener('keydown', key)
    const hide = setTimeout(() => setControls(false), 15000)
    return () => { window.removeEventListener('resize', fit); window.removeEventListener('keydown', key); clearTimeout(hide) }
  }, [])

  useEffect(() => {
    const load = async () => {
      try {
        const [s, r] = await Promise.all([
          fetch('/api/auction/state', { cache: 'no-store' }).then((x) => (x.ok ? x.json() : null)),
          regs.length ? Promise.resolve(null) : fetch('/api/registrations/sorted', { cache: 'no-store' }).then((x) => (x.ok ? x.json() : null)),
        ])
        if (r?.data) setRegs(r.data)
        if (!s) return
        setState(s)
        const last = Object.entries<any>(s.sold || {}).sort((a, b) => new Date(b[1].time).getTime() - new Date(a[1].time).getTime())[0]
        if (last) {
          const k = `${last[0]}|${last[1].team}|${last[1].points}`
          if (k !== lastKey.current) {
            lastKey.current = k
            setSold({ name: last[0], team: last[1].team, points: last[1].points })
            // Celebrate new sales only, not the one already on screen when the page opens.
            if (!first.current) {
              setCelebrate(true)
              setTimeout(() => setCelebrate(false), 8000)
            }
          }
        }
        first.current = false
      } catch {}
    }
    load()
    const t = setInterval(load, 3000)
    return () => clearInterval(t)
  }, [regs.length])

  const current = state?.currentPick?.fullName || ''
  const info = current ? regs.find((r) => norm(r.fullName) === norm(current)) : null
  const age = info ? parseInt(String(info.age ?? ''), 10) : NaN
  const soldProfile = sold ? profileByKey.get(normName(sold.name)) : undefined
  const teams = Object.entries(state?.summary || {})

  return (
    <div className="fixed inset-0 overflow-hidden bg-black" style={{ cursor: controls ? 'auto' : 'none' }}>
      <div className="absolute left-1/2 top-1/2 origin-center" style={{ width: W, height: H, transform: `translate(-50%, -50%) scale(${scale})` }}>
        <div className="flex h-full w-full flex-col bg-[#0b0f1a]">
          {/* Top sponsors */}
          <div className="flex gap-3 p-3" style={{ height: TOP }}>
            <div className="flex w-[260px] shrink-0 flex-col items-center justify-center rounded-xl bg-gradient-to-br from-[#7a1020] to-[#3b0810]">
              <div className="font-display text-[64px] leading-none tracking-display text-gold">JCL</div>
              <div className="text-[22px] font-bold tracking-[0.3em] text-white">AUCTION 2026</div>
            </div>
            <SponsorStrip list={TOP_SET} count={5} h={TOP - 24} />
          </div>

          {/* Camera + live panel */}
          <div className="flex min-h-0 flex-1">
            <div className="min-w-0 flex-1"><Camera showControls={controls} /></div>
            <div className="flex shrink-0 flex-col gap-3 bg-gradient-to-b from-[#0f3d2a] to-[#0b1d14] p-4" style={{ width: PANEL }}>
              <div className="shrink-0 text-center">
                <div className="font-display text-[40px] leading-none tracking-display text-white">JCL AUCTION 2026</div>
                <div className="mt-1 flex items-center justify-center gap-2 text-[20px] font-bold text-red-400">
                  <span className="inline-block h-3 w-3 animate-pulse rounded-full bg-red-500" /> LIVE
                </div>
              </div>

              <div className="rounded-2xl border-4 border-gold bg-gradient-to-br from-[#e8590c] to-[#c92a2a] p-3 text-center text-white">
                <div className="text-[18px] font-bold uppercase tracking-widest text-yellow-100">Current player</div>
                {current ? (
                  <div className="mt-2 flex items-center gap-3 text-left">
                    <PlayerPhoto url={info?.photoUrl} name={current} />
                    <div className="min-w-0 flex-1">
                      <div className={`truncate text-[30px] font-bold leading-tight ${age >= 35 ? 'text-yellow-200' : ''}`}>{current}</div>
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        {[
                          ['Serial', info?.serialNumber ?? '–'],
                          ['Age', Number.isFinite(age) ? age : '–'],
                          ['Style', info?.playingStyle || '–'],
                          ['T-shirt', info?.tshirtSize || '–'],
                        ].map(([k, v]) => (
                          <div key={String(k)} className="flex items-baseline justify-between gap-2 rounded-lg bg-black/30 px-2 py-1">
                            <span className="text-[14px] text-yellow-100">{k}</span>
                            <span className="truncate text-[19px] font-bold">{v}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-8 text-[26px] text-white/80">Next player coming up…</div>
                )}
              </div>

              <div className="flex items-center gap-3 rounded-2xl border-2 border-green-400/60 bg-green-900/60 p-3 text-white">
                {sold ? (
                  <>
                    <TeamLogo name={sold.team} size={64} className="rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] font-bold uppercase tracking-widest text-green-200">Last sold</div>
                      <div className="truncate text-[24px] font-bold">{soldProfile?.fullName || sold.name}</div>
                      <div className="text-[17px] text-white/80">{sold.team}</div>
                    </div>
                    <div className="text-right font-display text-[40px] leading-none text-gold">{sold.points}<div className="text-[14px] font-sans text-white/70">points</div></div>
                  </>
                ) : (
                  <div className="w-full text-center text-[20px] text-white/70">No player sold yet</div>
                )}
              </div>

              <div className="flex min-h-0 flex-1 flex-col rounded-2xl border-2 border-indigo-300/50 bg-gradient-to-b from-indigo-700 to-purple-800 p-3 text-white">
                <div className="mb-2 flex text-[15px] font-bold uppercase tracking-widest text-indigo-100">
                  <span className="flex-1">Team purses</span><span className="w-20 text-right">Squad</span><span className="w-24 text-right">Left</span>
                </div>
                <div className="grid min-h-0 flex-1 gap-1 overflow-hidden" style={{ gridTemplateRows: `repeat(${Math.max(teams.length, 1)}, minmax(0, 1fr))` }}>
                  {teams.map(([name, s]) => (
                    <div key={name} className="flex min-h-0 items-center gap-2 rounded-lg bg-white/10 px-2">
                      <TeamLogo name={name} size={24} className="rounded" />
                      <span className="flex-1 truncate text-[19px] font-semibold">{name}</span>
                      <span className="w-20 text-right text-[18px] text-white/80">{s.players ?? s.count}</span>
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
              <div className="flex w-[560px] shrink-0 gap-3">
                {MEDIA.map((s) => <SponsorTile key={s.name} s={s} h={BOTTOM - 24} />)}
              </div>
            )}
            <SponsorStrip list={BOTTOM_SET.length ? BOTTOM_SET : TOP_SET} count={MEDIA.length ? 5 : 7} h={BOTTOM - 24} offset={1500} />
          </div>
        </div>

        {/* SOLD celebration */}
        {celebrate && sold && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/85">
            <div className="text-center text-white">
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
