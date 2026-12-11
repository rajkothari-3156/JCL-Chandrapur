'use client'

import React, { useMemo, useState } from 'react'

type Reg = { fullName: string; tshirtSize: string | null }
type State = {
  teams: Record<string, { players: Array<{ fullName: string }> }>
  owners?: Record<string, { name: string; playing: boolean }>
  retentions?: Record<string, Array<{ fullName: string }>>
}

const norm = (s: string) => String(s || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()
const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '2XL', '3XL', '4XL']

function cleanSize(s: string | null | undefined) {
  const v = String(s || '').trim().toUpperCase()
  return v || null
}

function tally(rows: Array<{ size: string | null }>) {
  const counts: Record<string, number> = {}
  for (const r of rows) counts[r.size || '?'] = (counts[r.size || '?'] || 0) + 1
  const rank = (k: string) => (k === '?' ? 999 : SIZE_ORDER.indexOf(k) === -1 ? 500 : SIZE_ORDER.indexOf(k))
  return Object.entries(counts)
    .sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))
    .map(([k, n]) => `${k === '?' ? '❓' : k} × ${n}`)
    .join(', ')
}

export default function TshirtSizes({ state, regs, onClose }: { state: State | null; regs: Reg[]; onClose: () => void }) {
  const [copied, setCopied] = useState<string | null>(null)

  const teams = useMemo(() => {
    const exact = new Map(regs.map((r) => [norm(r.fullName), r]))
    // Fallback: same first and last word (catches middle names / "Ji" etc.)
    const loose = new Map<string, Reg | null>()
    for (const r of regs) {
      const w = norm(r.fullName).split(' ')
      const k = `${w[0]}|${w[w.length - 1]}`
      loose.set(k, loose.has(k) ? null : r) // null = ambiguous
    }
    const find = (name: string) => {
      const n = norm(name)
      if (exact.has(n)) return exact.get(n)!
      const w = n.split(' ')
      return loose.get(`${w[0]}|${w[w.length - 1]}`) || null
    }

    return Object.entries(state?.teams || {}).map(([team, t]) => {
      const names: Array<{ name: string; tag?: string }> = []
      const seen = new Set<string>()
      const add = (name: string, tag?: string) => {
        if (!name || seen.has(norm(name))) return
        seen.add(norm(name))
        names.push({ name, tag })
      }
      const owner = state?.owners?.[team]
      if (owner?.name) add(owner.name, owner.playing ? 'Owner' : 'Owner, non-playing')
      for (const r of state?.retentions?.[team] || []) add(r.fullName)
      for (const p of t.players || []) add(p.fullName)
      const rows = names.map((x) => ({ ...x, size: cleanSize(find(x.name)?.tshirtSize) }))
      return { team, rows }
    })
  }, [state, regs])

  const teamText = (t: (typeof teams)[number]) => {
    const lines = t.rows.map((r, i) => `${i + 1}. ${r.name}${r.tag ? ` (${r.tag})` : ''} – ${r.size || '❓ please share'}`)
    return [`*${t.team}*`, ...lines, `_Sizes: ${tally(t.rows)}_`].join('\n')
  }
  const header = '👕 *JCL 2026 – T-shirt sizes*\nPlease check your name and size, and reply with any corrections.'
  const allText = [header, ...teams.map(teamText), `*All teams:* ${tally(teams.flatMap((t) => t.rows))}`].join('\n\n')

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setCopied(key)
    setTimeout(() => setCopied((c) => (c === key ? null : c)), 2000)
  }
  const whatsapp = (text: string) => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank')

  const missing = teams.reduce((n, t) => n + t.rows.filter((r) => !r.size).length, 0)

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4" onClick={onClose}>
      <div className="card w-full max-w-3xl space-y-4 p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex-1">
            <div className="font-display text-2xl tracking-display text-fg">T-shirt sizes</div>
            <div className="text-sm text-muted">
              Sizes come from the registration form.{missing > 0 && ` ${missing} player${missing === 1 ? '' : 's'} without a size show ❓.`}
            </div>
          </div>
          <button type="button" className="btn-primary text-sm" onClick={() => copy('all', allText)}>{copied === 'all' ? 'Copied ✓' : 'Copy all teams'}</button>
          <button type="button" className="btn-secondary text-sm" onClick={() => whatsapp(allText)}>WhatsApp all</button>
          <button type="button" className="btn-secondary text-sm" onClick={onClose}>Close</button>
        </div>

        {teams.length === 0 && <div className="text-muted">No teams yet.</div>}
        <div className="grid gap-3 md:grid-cols-2">
          {teams.map((t) => {
            const text = `${header}\n\n${teamText(t)}`
            return (
              <div key={t.team} className="rounded-xl border border-line bg-surface/60 p-3">
                <div className="mb-2 flex items-center gap-2">
                  <div className="flex-1 font-semibold text-fg">{t.team}</div>
                  <button type="button" className="btn-secondary px-3 py-1 text-xs" onClick={() => copy(t.team, text)}>{copied === t.team ? 'Copied ✓' : 'Copy'}</button>
                  <button type="button" className="btn-secondary px-3 py-1 text-xs" onClick={() => whatsapp(text)}>WhatsApp</button>
                </div>
                <ol className="space-y-0.5 text-sm">
                  {t.rows.map((r, i) => (
                    <li key={r.name} className="flex gap-2">
                      <span className="w-5 text-right text-muted">{i + 1}.</span>
                      <span className="flex-1 text-fg">{r.name}{r.tag && <span className="text-muted"> ({r.tag})</span>}</span>
                      <span className={r.size ? 'font-semibold text-gold' : 'text-red-300'}>{r.size || '❓'}</span>
                    </li>
                  ))}
                </ol>
                <div className="mt-2 text-xs text-muted">{tally(t.rows)}</div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
