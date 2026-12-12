'use client'

// Builds the OBS link for the live match overlay and explains the OBS setup.
import React, { useEffect, useMemo, useState } from 'react'
import { GROUP_FIXTURES, KNOCKOUTS } from '@/lib/season'

const MATCHES = [
  ...GROUP_FIXTURES.map((f) => `Match ${f.matchNumber} · Group ${f.group}`),
  ...KNOCKOUTS.map((k) => k.label),
]

export default function MatchSetupPage() {
  const [teams, setTeams] = useState<string[]>([])
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [title, setTitle] = useState(MATCHES[0])
  const [bottom, setBottom] = useState(false)
  const [guide, setGuide] = useState(false)
  const [copied, setCopied] = useState(false)
  const [origin, setOrigin] = useState('')

  useEffect(() => {
    setOrigin(window.location.origin)
    fetch('/api/auction/state', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => setTeams(Object.keys(s?.teams || {})))
      .catch(() => {})
  }, [])

  const url = useMemo(() => {
    const p = new URLSearchParams()
    if (a) p.set('a', a)
    if (b) p.set('b', b)
    if (title) p.set('title', title)
    if (bottom) p.set('edge', 'bottom')
    if (guide) p.set('guide', '1')
    return `${origin}/match/overlay?${p.toString()}`
  }, [a, b, title, bottom, guide, origin])

  const copy = async () => {
    await navigator.clipboard.writeText(url).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const select = 'w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-fg'
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <div>
        <div className="text-sm font-bold uppercase tracking-[0.2em] text-brand-soft">JCL 2026 · Live stream</div>
        <h1 className="text-5xl text-fg">Match overlay for OBS</h1>
        <p className="mt-2 text-muted">JCL branding and sponsors on top of your camera. The score comes from the CricHeroes overlay, added in OBS as its own source.</p>
      </div>

      <div className="card space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block"><span className="mb-1 block text-sm text-muted">Team 1</span>
            <select className={select} value={a} onChange={(e) => setA(e.target.value)}>
              <option value="">Choose…</option>{teams.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label className="block"><span className="mb-1 block text-sm text-muted">Team 2</span>
            <select className={select} value={b} onChange={(e) => setB(e.target.value)}>
              <option value="">Choose…</option>{teams.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
        </div>
        <label className="block"><span className="mb-1 block text-sm text-muted">Match</span>
          <select className={select} value={title} onChange={(e) => setTitle(e.target.value)}>
            {MATCHES.map((m) => <option key={m}>{m}</option>)}
          </select>
        </label>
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
          <li><b className="text-fg">JCL overlay:</b> Sources → + → Browser → paste the link above, width 1920, height 1080. Keep it at the top of the source list.</li>
          <li><b className="text-fg">YouTube:</b> Settings → Stream → Service: YouTube → Connect Account, then Start Streaming.</li>
        </ol>
        <p className="text-sm text-muted">New match? Change the teams here, copy the new link, and paste it into the JCL overlay source (double-click it in OBS).</p>
      </div>
    </main>
  )
}
