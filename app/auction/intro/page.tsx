'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Gavel, Play, RotateCcw, X } from 'lucide-react'
import { AuctionIntro, IntroCue, IntroPhase, prefetchIntroVoice } from '@/lib/auctionIntro'

// Full-screen "auction night" opener for the projector / OBS: a bass-heavy announcer,
// a synthesized trailer score and visuals cued to the audio clock.

type Ember = { x: number; y: number; vx: number; vy: number; r: number; a: number; teal: boolean }
type Confetti = { x: number; y: number; vx: number; vy: number; w: number; h: number; rot: number; vr: number; color: string; life: number }

const CONFETTI_COLORS = ['#FBBF24', '#FDE68A', '#F59E0B', '#14B8A6', '#5EEAD4', '#FFFFFF']

export default function AuctionIntroPage() {
  const [phase, setPhase] = useState<IntroPhase>('idle')
  const [hitKey, setHitKey] = useState(0)
  const [hitKind, setHitKind] = useState<IntroCue['hit']>()
  const [loadingAudio, setLoadingAudio] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [players, setPlayers] = useState<string[]>([])
  // Opened from the presentation screen: the final button goes on to the rules there.
  const [fromPresent, setFromPresent] = useState(false)
  useEffect(() => setFromPresent(new URLSearchParams(window.location.search).get('from') === 'present'), [])

  const engineRef = useRef<AuctionIntro | null>(null)
  const rawVoiceRef = useRef<Promise<Record<string, ArrayBuffer>> | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const burstRef = useRef(0)
  const rafRef = useRef<number>(0)

  // Preload voice + data so the click starts instantly
  useEffect(() => {
    rawVoiceRef.current = prefetchIntroVoice()
    rawVoiceRef.current.catch(() => {})
    fetch('/api/registrations/sorted', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => setPlayers((j?.data || []).map((p: any) => String(p.fullName || '').trim()).filter(Boolean)))
      .catch(() => {})
    return () => {
      cancelAnimationFrame(rafRef.current)
      engineRef.current?.stop()
    }
  }, [])

  // Canvas: drifting embers that speed up and glow with the bass, plus confetti bursts on the drop
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const c = canvas.getContext('2d')
    if (!c) return
    let w = 0
    let h = 0
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = window.innerWidth
      h = window.innerHeight
      canvas.width = w * dpr
      canvas.height = h * dpr
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    const embers: Ember[] = Array.from({ length: 160 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.3,
      vy: -0.2 - Math.random() * 0.6,
      r: 0.6 + Math.random() * 2.2,
      a: 0.2 + Math.random() * 0.6,
      teal: Math.random() < 0.25,
    }))
    let confetti: Confetti[] = []
    let lastBurst = burstRef.current
    let raf = 0

    const loop = () => {
      const bass = engineRef.current?.bass() ?? 0
      c.clearRect(0, 0, w, h)

      // bass-reactive core glow
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.6)
      g.addColorStop(0, `rgba(251,191,36,${0.05 + bass * 0.35})`)
      g.addColorStop(0.4, `rgba(20,184,166,${0.02 + bass * 0.1})`)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      c.fillStyle = g
      c.fillRect(0, 0, w, h)

      const speed = 1 + bass * 6
      c.globalCompositeOperation = 'lighter'
      for (const e of embers) {
        e.x += e.vx * speed
        e.y += e.vy * speed
        if (e.y < -10) {
          e.y = h + 10
          e.x = Math.random() * w
        }
        if (e.x < -10) e.x = w + 10
        if (e.x > w + 10) e.x = -10
        c.beginPath()
        c.fillStyle = e.teal ? `rgba(94,234,212,${e.a * (0.5 + bass)})` : `rgba(253,230,138,${e.a * (0.5 + bass)})`
        c.arc(e.x, e.y, e.r * (1 + bass * 1.5), 0, Math.PI * 2)
        c.fill()
      }
      c.globalCompositeOperation = 'source-over'

      if (burstRef.current !== lastBurst) {
        lastBurst = burstRef.current
        for (let i = 0; i < 420; i++) {
          const ang = Math.random() * Math.PI * 2
          const v = 6 + Math.random() * 16
          confetti.push({
            x: w / 2,
            y: h / 2,
            vx: Math.cos(ang) * v,
            vy: Math.sin(ang) * v - 6,
            w: 6 + Math.random() * 8,
            h: 3 + Math.random() * 6,
            rot: Math.random() * Math.PI,
            vr: (Math.random() - 0.5) * 0.4,
            color: CONFETTI_COLORS[(Math.random() * CONFETTI_COLORS.length) | 0],
            life: 1,
          })
        }
      }
      confetti = confetti.filter((p) => p.life > 0 && p.y < h + 40)
      for (const p of confetti) {
        p.vx *= 0.985
        p.vy = p.vy * 0.985 + 0.35
        p.x += p.vx
        p.y += p.vy
        p.rot += p.vr
        p.life -= 0.004
        c.save()
        c.translate(p.x, p.y)
        c.rotate(p.rot)
        c.globalAlpha = Math.max(0, Math.min(1, p.life * 1.5))
        c.fillStyle = p.color
        c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot * 2)))
        c.restore()
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [])

  const start = useCallback(async () => {
    if (loadingAudio) return
    setError(null)
    setLoadingAudio(true)
    try {
      engineRef.current?.stop()
      const engine = new AuctionIntro()
      engineRef.current = engine
      await engine.ctx.resume()
      document.documentElement.requestFullscreen?.().catch(() => {})
      await engine.load(await (rawVoiceRef.current ?? prefetchIntroVoice()))
      const { cues } = engine.start()
      setPhase('idle')
      let i = 0
      const tick = () => {
        const now = engine.ctx.currentTime
        while (i < cues.length && now >= cues[i].at) {
          const cue = cues[i++]
          if (cue.phase) setPhase(cue.phase)
          if (cue.hit) {
            setHitKind(cue.hit)
            setHitKey((k) => k + 1)
            if (cue.hit === 'drop') burstRef.current++
          }
        }
        if (i < cues.length) rafRef.current = requestAnimationFrame(tick)
      }
      cancelAnimationFrame(rafRef.current)
      rafRef.current = requestAnimationFrame(tick)
    } catch (e: any) {
      setError(e?.message || 'Could not start audio')
    } finally {
      setLoadingAudio(false)
    }
  }, [loadingAudio])

  useEffect(() => {
    if (phase === 'logo') burstRef.current++
  }, [phase])

  const skip = () => {
    cancelAnimationFrame(rafRef.current)
    engineRef.current?.stop()
    engineRef.current = null
    setPhase('end')
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === ' ' || e.key === 'Enter') && phase === 'idle' && !engineRef.current) {
        e.preventDefault()
        start()
      }
      if (e.key.toLowerCase() === 'f') document.documentElement.requestFullscreen?.().catch(() => {})
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, start])

  const started = phase !== 'idle' || engineRef.current !== null
  const bright = ['jcl', 'season', 'teams', 'legends', 'begin', 'logo', 'end'].includes(phase)
  const names = players.length ? players : ['JCL 2026']

  return (
    <div className="fixed inset-0 z-[100] overflow-hidden bg-black text-white select-none">
      <style>{CSS}</style>

      <div key={`shake-${hitKey}`} className={`absolute inset-0 ${hitKey ? (hitKind === 'drop' ? 'ai-shake-big' : 'ai-shake') : ''}`}>
        {/* stadium floodlight beams */}
        <div className={`absolute inset-0 transition-opacity duration-[2000ms] ${bright ? 'opacity-100' : 'opacity-0'}`}>
          <div className="ai-beam ai-beam-l" />
          <div className="ai-beam ai-beam-r" />
          <div className="ai-beam ai-beam-c" />
        </div>

        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(0,0,0,0.85)_100%)]" />

        <div className="absolute inset-0 flex items-center justify-center px-6 text-center">
          {phase === 'ladies' && (
            <div key="ladies" className="ai-track font-display text-4xl uppercase text-white/90 md:text-6xl">
              Gentlemen
            </div>
          )}

          {phase === 'jcl' && (
            <div key="jcl" className="flex flex-col items-center">
              <div className="ai-slam ai-gold font-display leading-none text-[28vw] md:text-[22vw]">JCL</div>
              <div className="ai-track-slow -mt-[2vw] font-display text-2xl uppercase text-white/90 md:text-5xl">Jain Cricket League</div>
              <div className="ai-rise mt-3 text-sm font-semibold uppercase tracking-[0.6em] text-brand-soft md:text-xl" style={{ animationDelay: '1.4s' }}>
                Chandrapur
              </div>
            </div>
          )}

          {phase === 'season' && (
            <div key="season" className="inline-flex flex-col items-end">
              <div className="flex items-baseline gap-[3vw]">
                <span className="ai-track font-display uppercase leading-none text-white/85 text-[12vw] md:text-[9vw]">Season</span>
                <span className="ai-gold ai-shimmer font-display leading-none text-[30vw] md:text-[24vw]">4</span>
              </div>
              <div className="ai-track -mt-[2vw] font-display leading-none tracking-[0.3em] text-white/80 text-[7vw] md:text-[5vw]">2026</div>
            </div>
          )}

          {phase === 'teams' && (
            <div key="teams" className="flex max-w-6xl flex-col items-center gap-8">
              <div className="ai-rise font-display text-4xl uppercase md:text-7xl">
                The teams are <span className="ai-gold">ready</span>
              </div>
              <div className="ai-rise font-display text-3xl uppercase text-white/80 md:text-5xl" style={{ animationDelay: '1.4s' }}>
                The wallets are <span className="text-brand-soft">loaded</span>
              </div>
            </div>
          )}

          {phase === 'legends' && (
            <div key="legends" className="absolute inset-0 flex items-center justify-center">
              <div className="absolute inset-0 flex flex-col justify-center gap-6 opacity-40">
                {[0, 1, 2, 3, 4].map((row) => (
                  <div key={row} className="flex whitespace-nowrap font-display text-4xl uppercase text-white/50 md:text-6xl">
                    <div className={row % 2 ? 'ai-marquee-r' : 'ai-marquee'} style={{ animationDuration: `${14 + row * 4}s` }}>
                      {[...names.slice(row * 7), ...names.slice(0, row * 7), ...names].map((n, i) => (
                        <span key={i} className="mx-6">
                          {n} <span className="text-gold">•</span>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="relative">
                <div className="ai-track font-display text-3xl uppercase text-white md:text-5xl">Tonight</div>
                <div className="ai-slam ai-gold mt-2 font-display text-6xl uppercase md:text-[9vw] md:leading-none" style={{ animationDelay: '0.5s' }}>
                  Legends will be bought
                </div>
              </div>
            </div>
          )}

          {phase === 'let' && (
            <div key="let" className="ai-track-slow font-display text-4xl uppercase text-white md:text-7xl">
              Let the auction…
            </div>
          )}

          {phase === 'begin' && (
            <div key="begin" className="relative flex flex-col items-center">
              <div className="ai-ring" />
              <div className="ai-ring" style={{ animationDelay: '0.15s' }} />
              <div className="ai-ring" style={{ animationDelay: '0.3s' }} />
              <Gavel className="ai-gavel mb-2 h-20 w-20 text-gold drop-shadow-[0_0_25px_rgba(251,191,36,0.8)] md:h-32 md:w-32" />
              <div className="font-display text-4xl uppercase tracking-[0.3em] text-white md:text-7xl">Let the auction</div>
              <div className="ai-gold ai-shimmer ai-pulse font-display leading-[0.85] text-[30vw] md:text-[22vw]">Begin</div>
            </div>
          )}
          {(phase === 'logo' || phase === 'end') && (
            <div key="logo" className="relative flex flex-col items-center">
              <div className="relative">
                <div className="ai-halo" />
                <div className="ai-ring" />
                <div className="ai-ring" style={{ animationDelay: '0.2s' }} />
                <div className="ai-logo-wrap">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/jcl-logo.jpg" alt="JCL — Jain Cricket League" className="ai-logo" />
                  <div className="ai-logo-shine" />
                </div>
              </div>
              <div className="ai-rise mt-2 flex items-center gap-4" style={{ animationDelay: '1.2s' }}>
                <span className="text-sm font-semibold uppercase tracking-[0.4em] text-white/70 md:text-xl">Presented by</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/sponsors/title-jbcc.jpeg" alt="Jain Brothers Cricket Club" className="h-16 w-16 rounded-full bg-white object-contain shadow-[0_0_30px_rgba(251,191,36,0.5)] md:h-24 md:w-24" />
              </div>
              {phase === 'end' && (
                <div className="ai-rise mt-4 flex flex-wrap justify-center gap-3">
                  {fromPresent ? (
                    <Link href="/auction/present?stage=rules" className="btn-primary inline-flex items-center gap-2 rounded-lg bg-gold px-6 py-3 font-semibold text-black hover:bg-gold-soft">
                      <Gavel className="h-5 w-5" /> Start auction
                    </Link>
                  ) : (
                    <Link href="/auction" className="btn-primary inline-flex items-center gap-2 rounded-lg bg-gold px-6 py-3 font-semibold text-black hover:bg-gold-soft">
                      <Gavel className="h-5 w-5" /> Go to auction
                    </Link>
                  )}
                  <button onClick={start} className="inline-flex items-center gap-2 rounded-lg border border-white/30 px-6 py-3 font-semibold text-white hover:bg-white/10">
                    <RotateCcw className="h-5 w-5" /> Replay
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* white flash on every hit */}
      {hitKey > 0 && <div key={`flash-${hitKey}`} className={`pointer-events-none absolute inset-0 bg-white ${hitKind === 'drop' ? 'ai-flash-big' : 'ai-flash'}`} />}

      {!started && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-8 bg-black px-6 text-center">
          <div className="text-xs font-semibold uppercase tracking-[0.5em] text-muted">JCL 2026 · Auction Night</div>
          <button
            onClick={start}
            disabled={loadingAudio}
            className="group grid h-36 w-36 place-items-center rounded-full border-2 border-gold/70 bg-gold/10 shadow-[0_0_60px_rgba(251,191,36,0.35)] transition hover:scale-105 hover:bg-gold/20 disabled:opacity-60"
            aria-label="Start the auction intro"
          >
            <Play className="h-14 w-14 translate-x-1 text-gold" />
          </button>
          <div className="max-w-md text-sm text-muted">
            {loadingAudio ? 'Loading…' : 'Turn the speakers up. Click or press Space to start — it goes full screen.'}
          </div>
          {error && <div className="text-sm text-red-400">{error}</div>}
        </div>
      )}

      {started && phase !== 'end' && (
        <button onClick={skip} className="absolute right-4 top-4 z-10 inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs text-white/30 hover:bg-white/10 hover:text-white/80">
          Skip <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}

const CSS = `
.ai-gold {
  background: linear-gradient(180deg, #FFFBEB 0%, #FDE68A 28%, #FBBF24 55%, #D97706 78%, #92400E 100%);
  background-size: 100% 100%;
  -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 0 28px rgba(251,191,36,0.55)) drop-shadow(0 6px 0 rgba(0,0,0,0.6));
}
.ai-shimmer {
  background-image: linear-gradient(100deg, transparent 35%, rgba(255,255,255,0.95) 50%, transparent 65%),
    linear-gradient(180deg, #FFFBEB 0%, #FDE68A 28%, #FBBF24 55%, #D97706 78%, #92400E 100%);
  background-size: 250% 100%, 100% 100%;
  background-repeat: no-repeat;
  animation-name: ai-slam, ai-shimmer;
  animation-duration: 0.9s, 2.4s;
  animation-delay: 0s, 0.6s;
  animation-timing-function: cubic-bezier(.2,.9,.3,1.2), ease-in-out;
  animation-iteration-count: 1, infinite;
  animation-fill-mode: both, none;
}
@keyframes ai-shimmer { 0% { background-position: 150% 0, 0 0 } 100% { background-position: -100% 0, 0 0 } }
.ai-slam { animation: ai-slam 0.9s cubic-bezier(.2,.9,.3,1.2) both; }
@keyframes ai-slam {
  0% { transform: scale(2.8); opacity: 0; filter: blur(24px); }
  55% { transform: scale(0.95); opacity: 1; filter: blur(0); }
  100% { transform: scale(1); opacity: 1; }
}
.ai-track { animation: ai-track 1.6s cubic-bezier(.16,1,.3,1) both; }
.ai-track-slow { animation: ai-track 2.6s cubic-bezier(.16,1,.3,1) both; }
@keyframes ai-track {
  0% { letter-spacing: 1.1em; opacity: 0; filter: blur(14px); }
  100% { letter-spacing: 0.25em; opacity: 1; filter: blur(0); }
}
.ai-rise { animation: ai-rise 0.9s cubic-bezier(.16,1,.3,1) both; }
@keyframes ai-rise { from { transform: translateY(40px); opacity: 0; filter: blur(8px); } to { transform: none; opacity: 1; filter: blur(0); } }
.ai-fly { animation: ai-fly 0.7s cubic-bezier(.2,.9,.3,1.3) both; }
@keyframes ai-fly { from { transform: translateY(80px) scale(0.6) rotate(-4deg); opacity: 0; filter: blur(10px); } to { transform: none; opacity: 1; filter: blur(0); } }
.ai-marquee { display: inline-block; animation: ai-marquee linear infinite; }
.ai-marquee-r { display: inline-block; animation: ai-marquee linear infinite reverse; }
@keyframes ai-marquee { from { transform: translateX(0); } to { transform: translateX(-50%); } }
.ai-flash { animation: ai-flash 0.6s ease-out both; }
.ai-flash-big { animation: ai-flash 1.4s ease-out both; }
@keyframes ai-flash { 0% { opacity: 0.85; } 100% { opacity: 0; } }
.ai-shake { animation: ai-shake 0.5s cubic-bezier(.36,.07,.19,.97) both; }
.ai-shake-big { animation: ai-shake 0.9s cubic-bezier(.36,.07,.19,.97) both; }
@keyframes ai-shake {
  10%, 90% { transform: translate(-3px, 2px); }
  20%, 80% { transform: translate(6px, -4px); }
  30%, 50%, 70% { transform: translate(-10px, 6px) scale(1.01); }
  40%, 60% { transform: translate(10px, -6px) scale(1.01); }
}
.ai-ring {
  position: absolute; left: 50%; top: 55%; width: 40vmin; height: 40vmin; border-radius: 9999px;
  border: 6px solid rgba(251,191,36,0.8); box-shadow: 0 0 60px rgba(251,191,36,0.6), inset 0 0 40px rgba(251,191,36,0.4);
  animation: ai-ring 1.6s cubic-bezier(.1,.8,.3,1) both; pointer-events: none;
}
@keyframes ai-ring { from { transform: translate(-50%,-50%) scale(0); opacity: 1; } to { transform: translate(-50%,-50%) scale(4.5); opacity: 0; } }
.ai-gavel { animation: ai-gavel 0.7s cubic-bezier(.5,0,.5,1.4) both; transform-origin: 80% 80%; }
@keyframes ai-gavel { 0% { transform: rotate(-70deg) translateY(-60px); opacity: 0; } 60% { transform: rotate(8deg); opacity: 1; } 100% { transform: rotate(0); opacity: 1; } }
.ai-pulse { animation-name: ai-slam, ai-shimmer, ai-pulse; animation-duration: 0.9s, 2.4s, 0.469s; animation-delay: 0s, 0.6s, 0.9s; animation-iteration-count: 1, infinite, infinite; animation-timing-function: cubic-bezier(.2,.9,.3,1.2), ease-in-out, ease-out; animation-fill-mode: both, none, none; }
@keyframes ai-pulse { 0% { transform: scale(1.04); } 100% { transform: scale(1); } }
.ai-logo-wrap { position: relative; width: min(56vh, 76vw); aspect-ratio: 2048 / 1956; animation: ai-logo-in 1.6s cubic-bezier(.16,1,.3,1) both, ai-float 5s ease-in-out 1.8s infinite; }
.ai-logo { width: 100%; height: 100%; object-fit: contain; mix-blend-mode: screen; -webkit-mask-image: radial-gradient(ellipse at center, #000 58%, transparent 74%); mask-image: radial-gradient(ellipse at center, #000 58%, transparent 74%); animation: ai-logo-glow 2.4s ease-in-out 1.6s infinite; }
@keyframes ai-logo-in {
  0% { transform: scale(0.25) rotate(-12deg); opacity: 0; filter: blur(24px) brightness(3); }
  55% { transform: scale(1.07) rotate(1.5deg); opacity: 1; filter: blur(0) brightness(1.6); }
  75% { transform: scale(0.98) rotate(0); filter: brightness(1.1); }
  100% { transform: none; opacity: 1; filter: none; }
}
@keyframes ai-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-1.2vh); } }
@keyframes ai-logo-glow { 0%, 100% { filter: drop-shadow(0 0 0 rgba(251,191,36,0)); } 50% { filter: drop-shadow(0 0 28px rgba(251,191,36,0.45)); } }
.ai-logo-shine { position: absolute; inset: 0; pointer-events: none; mix-blend-mode: overlay; background: linear-gradient(105deg, transparent 38%, rgba(255,255,255,0.85) 50%, transparent 62%); background-size: 250% 100%; background-repeat: no-repeat; -webkit-mask-image: radial-gradient(ellipse at center, #000 50%, transparent 70%); mask-image: radial-gradient(ellipse at center, #000 50%, transparent 70%); animation: ai-shine 3.2s ease-in-out 1.1s infinite; }
@keyframes ai-shine { 0% { background-position: 150% 0; } 45%, 100% { background-position: -60% 0; } }
.ai-halo { position: absolute; inset: 0; margin: auto; width: 80%; aspect-ratio: 1; border-radius: 9999px; background: conic-gradient(from 0deg, #f97316, #facc15, #22c55e, #06b6d4, #6366f1, #ec4899, #f97316); filter: blur(60px); opacity: 0; animation: ai-halo-in 1.6s ease-out 0.2s forwards, ai-spin 9s linear infinite; }
@keyframes ai-halo-in { to { opacity: 0.5; } }
@keyframes ai-spin { from { rotate: 0deg; } to { rotate: 360deg; } }
.ai-beam {
  position: absolute; bottom: -10vh; width: 30vw; height: 140vh; transform-origin: 50% 100%;
  background: linear-gradient(to top, rgba(253,230,138,0.28), rgba(253,230,138,0.06) 55%, transparent 80%);
  clip-path: polygon(45% 100%, 55% 100%, 100% 0, 0 0); filter: blur(6px); mix-blend-mode: screen;
}
.ai-beam-l { left: 0; animation: ai-sweep-l 6s ease-in-out infinite alternate; }
.ai-beam-r { right: 0; animation: ai-sweep-r 7s ease-in-out infinite alternate; }
.ai-beam-c { left: 35vw; opacity: 0.6; background: linear-gradient(to top, rgba(94,234,212,0.22), transparent 75%); animation: ai-sweep-c 9s ease-in-out infinite alternate; }
@keyframes ai-sweep-l { from { transform: rotate(12deg); } to { transform: rotate(38deg); } }
@keyframes ai-sweep-r { from { transform: rotate(-12deg); } to { transform: rotate(-38deg); } }
@keyframes ai-sweep-c { from { transform: rotate(-18deg); } to { transform: rotate(18deg); } }
@media (prefers-reduced-motion: reduce) { .ai-shake, .ai-shake-big { animation: none; } }
`
