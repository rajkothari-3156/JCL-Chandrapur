'use client'

// Runs the match day: every tournament match in playing order, with one fixed OBS overlay link that follows
// whichever match is on. Marking a match completed (admin only) moves the overlay to the next one.
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import TeamLogo from '@/components/TeamLogo'
import WallControls from '@/components/match/WallControls'
import { adminLogin, adminStatus } from '@/lib/adminClient'
import { EMPTY_DAY, MATCHES, MatchDay, NO_TOSS, teamsOf } from '@/lib/matchDay'
import { MATCH_START, TOURNAMENT_DAYS, prettyDate } from '@/lib/season'

type Live = MatchDay & { byNumber: Record<string, string> }

function TossRow({ label, value, options, busy, onPick }: { label: string; value: string; options: [string, string][]; busy: boolean; onPick: (v: string) => void }) {
  return (
    <div role="group" aria-label={label}>
      <span className="mb-1 block text-sm text-muted">{label}</span>
      <div className="grid grid-cols-2 gap-3">
        {options.map(([v, text]) => (
          <button key={v} aria-pressed={value === v} disabled={busy} onClick={() => onPick(v)}
            className={`rounded-lg border-2 px-3 py-2 font-bold disabled:opacity-60 ${value === v ? 'border-gold bg-gold text-ink' : 'border-line bg-surface-2 text-fg'}`}>{text}</button>
        ))}
      </div>
    </div>
  )
}

export default function MatchDayPage() {
  const [live, setLive] = useState<Live | null>(null)
  const [teams, setTeams] = useState<string[]>([])
  const [admin, setAdmin] = useState(false)
  const [login, setLogin] = useState({ user: '', pass: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [bottom, setBottom] = useState(false)
  const [guide, setGuide] = useState(false)
  const [copied, setCopied] = useState(false)
  const [origin, setOrigin] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/match/current', { cache: 'no-store' })
      if (!res.ok) throw new Error()
      setLive(await res.json())
    } catch {
      setError('Could not load the matches. Refresh the page to try again.')
    }
  }, [])

  useEffect(() => {
    setOrigin(window.location.origin)
    load()
    adminStatus().then(setAdmin)
    fetch('/api/auction/state', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => setTeams(Object.keys(s?.teams || {})))
      .catch(() => {})
  }, [load])

  const send = async (body: Record<string, unknown>) => {
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/match/current', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const j = await res.json().catch(() => ({}))
      if (res.status === 401) setAdmin(false)
      if (!res.ok) throw new Error(j?.error || 'Could not save')
      setLive(j)
    } catch (e: any) {
      setError(`Not saved: ${e?.message || 'network error'}. Please try again.`)
    } finally {
      setBusy(false)
    }
  }

  const url = useMemo(() => {
    const p = new URLSearchParams()
    if (bottom) p.set('edge', 'bottom')
    if (guide) p.set('guide', '1')
    const q = p.toString()
    return `${origin}/match/overlay${q ? `?${q}` : ''}`
  }, [bottom, guide, origin])

  const copy = async () => {
    await navigator.clipboard.writeText(url).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const day = live || EMPTY_DAY
  const byNumber = live?.byNumber || {}
  const match = MATCHES.find((m) => m.n === day.current) || MATCHES[0]
  const now = teamsOf(match, day, byNumber)
  const toss = day.tosses?.[match.n] || NO_TOSS
  // A winner who is no longer in the match (the teams were changed) has to be chosen again.
  const winner = toss.winner && [now.a, now.b].includes(toss.winner) ? toss.winner : ''
  const sendToss = (change: Partial<typeof toss>) => send({ action: 'toss', n: match.n, ...toss, winner, ...change })
  const isDone = (n: number) => day.done.includes(n)
  const options = Array.from(new Set([...Object.values(byNumber), ...teams]))
  const field = 'w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-fg'

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <div>
        <div className="text-sm font-bold uppercase tracking-[0.2em] text-brand-soft">JCL 2026 · Live stream</div>
        <h1 className="text-5xl text-fg">Matches</h1>
        <p className="mt-2 text-muted">Press Match completed when a match ends and the stream overlay moves to the next one. The score comes from the CricHeroes overlay, added in OBS as its own source.</p>
      </div>

      {error && <div role="alert" className="rounded-lg border border-red-500/50 bg-red-500/10 px-4 py-3 text-fg">{error}</div>}

      <div className="card space-y-4">
        <div>
          <div className="text-sm font-bold uppercase tracking-[0.15em] text-gold">{isDone(match.n) ? 'All matches completed' : 'On now'}</div>
          <h2 className="text-3xl text-fg">{match.title}</h2>
          {match.note && <p className="text-sm text-muted">{match.note}. Choose the two teams once they are known.</p>}
        </div>
        {admin ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {(['a', 'b'] as const).map((side, i) => (
                <label key={side} className="block"><span className="mb-1 block text-sm text-muted">Team {i + 1}</span>
                  <select className={field} disabled={busy || !live} value={now[side]} onChange={(e) => send({ action: 'teams', n: match.n, ...now, [side]: e.target.value })}>
                    <option value="">Choose…</option>{options.map((t) => <option key={t}>{t}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <fieldset className="space-y-3 rounded-lg border border-line p-4">
              <legend className="px-1 text-sm font-bold uppercase tracking-[0.15em] text-muted">Toss</legend>
              {now.a && now.b ? (
                <>
                  <TossRow label="Won by" value={winner} busy={busy} options={[[now.a, now.a], [now.b, now.b]]} onPick={(v) => sendToss({ winner: v })} />
                  <TossRow label="Chose to" value={toss.choice} busy={busy} options={[['bat', 'Bat'], ['bowl', 'Bowl']]} onPick={(v) => sendToss({ choice: v as typeof toss.choice })} />
                  <button className={`${toss.show ? 'btn-secondary' : 'btn-primary'} disabled:opacity-40`} disabled={busy || !winner || !toss.choice} onClick={() => sendToss({ show: !toss.show })}>
                    {toss.show ? 'Hide toss from overlay' : 'Show toss on overlay'}
                  </button>
                  {toss.show && winner && toss.choice && <p className="text-sm text-gold">On the overlay now</p>}
                </>
              ) : <p className="text-sm text-muted">Choose both teams first.</p>}
            </fieldset>
            <button className="btn-primary disabled:opacity-40" disabled={busy || !live || isDone(match.n)} onClick={() => send({ action: 'complete', n: match.n })}>
              {busy ? 'Saving…' : 'Match completed'}
            </button>
          </>
        ) : (
          <>
            <div className="text-xl font-semibold text-fg">{now.a || 'To be decided'} <span className="text-muted">vs</span> {now.b || 'To be decided'}</div>
            <form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]" onSubmit={async (e) => {
              e.preventDefault()
              setError('')
              const r = await adminLogin(login.user, login.pass)
              if (r.ok) { setAdmin(true); setLogin({ user: '', pass: '' }) } else setError(r.error || 'Login failed')
            }}>
              <input className={field} aria-label="Admin username" placeholder="Admin username" autoComplete="username" value={login.user} onChange={(e) => setLogin({ ...login, user: e.target.value })} />
              <input className={field} aria-label="Password" placeholder="Password" type="password" autoComplete="current-password" value={login.pass} onChange={(e) => setLogin({ ...login, pass: e.target.value })} />
              <button className="btn-secondary">Log in</button>
            </form>
            <p className="text-sm text-muted">Use the auction desk login to mark matches completed.</p>
          </>
        )}
      </div>

      <WallControls admin={admin} onLoggedOut={() => setAdmin(false)} />

      <div className="card space-y-5">
        <h2 className="text-3xl text-fg">All matches</h2>
        {TOURNAMENT_DAYS.map((d) => (
          <section key={d.date}>
            <h3 className="mb-2 text-sm font-bold uppercase tracking-[0.15em] text-muted">{d.day}, {prettyDate(d.date)} · from {MATCH_START}</h3>
            <ol className="space-y-2">
              {MATCHES.filter((m) => m.date === d.date).map((m) => {
                const t = teamsOf(m, day, byNumber)
                const on = m.n === match.n && !isDone(m.n)
                return (
                  <li key={m.n} aria-current={on ? 'true' : undefined} className={`flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border px-3 py-2 text-fg ${on ? 'border-gold bg-surface-2' : 'border-line'}`}>
                    <span className="w-36 shrink-0 text-sm text-muted">{m.title}</span>
                    {t.a || t.b ? (
                      <span className="flex flex-wrap items-center gap-2 font-semibold">
                        {t.a ? <><TeamLogo name={t.a} size={26} />{t.a}</> : 'To be decided'}
                        <span className="text-muted">vs</span>
                        {t.b ? <><TeamLogo name={t.b} size={26} />{t.b}</> : 'To be decided'}
                      </span>
                    ) : <span className="text-muted">{m.note || (live ? 'Teams not set' : 'Loading…')}</span>}
                    <span className="ml-auto flex items-center gap-3 text-sm">
                      {on && <span className="font-bold text-gold">On now</span>}
                      {isDone(m.n) && <span className="text-muted">Done</span>}
                      {admin && !on && <button className="text-brand-soft underline disabled:opacity-40" disabled={busy} onClick={() => send({ action: 'show', n: m.n })}>Put on screen</button>}
                    </span>
                  </li>
                )
              })}
            </ol>
          </section>
        ))}
      </div>

      <div className="card space-y-4">
        <h2 className="text-3xl text-fg">Overlay link</h2>
        <p className="text-muted">One link for the whole tournament. It always shows the match that is on.</p>
        <label className="flex items-center gap-2 text-fg"><input type="checkbox" checked={bottom} onChange={(e) => setBottom(e.target.checked)} /> CricHeroes ticker is at the top (put JCL branding at the bottom)</label>
        <label className="flex items-center gap-2 text-fg"><input type="checkbox" checked={guide} onChange={(e) => setGuide(e.target.checked)} /> Show the ticker area guide (for lining up; turn off before going live)</label>
        <div className="rounded-lg border border-line bg-ink p-3 font-mono text-sm text-fg break-all">{url}</div>
        <div className="flex gap-3">
          <button className="btn-primary" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
          <a className="btn-secondary" href={url} target="_blank" rel="noreferrer">Preview</a>
        </div>
      </div>

      <div className="card space-y-2 text-fg">
        <h2 className="text-3xl">OBS setup</h2>
        <ol className="list-decimal space-y-2 pl-5 text-muted">
          <li><b className="text-fg">Settings → Video:</b> base and output resolution 1920×1080.</li>
          <li><b className="text-fg">Camera:</b> Sources → + → Video Capture Device → your camera. Stretch it to fill the frame.</li>
          <li><b className="text-fg">Score:</b> Sources → + → Browser → paste the CricHeroes overlay link for the match, width 1920, height 1080.</li>
          <li><b className="text-fg">JCL overlay:</b> Sources → + → Browser → paste the overlay link from this page, width 1920, height 1080. Keep it at the top of the source list.</li>
          <li><b className="text-fg">YouTube:</b> Settings → Stream → Service: YouTube → Connect Account, then Start Streaming.</li>
        </ol>
        <p className="text-sm text-muted">Add the link once. When a match ends, press Match completed here and the overlay moves to the next match by itself within a few seconds.</p>
      </div>
    </main>
  )
}
