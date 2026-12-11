'use client'

import React, { useMemo, useState } from 'react'
import { Reg, buildSquads, sizeTally as tally, tshirtAllMessage, tshirtMessage } from '@/lib/squads'

type State = Parameters<typeof buildSquads>[0]

export default function TshirtSizes({ state, regs, onClose }: { state: State | null; regs: Reg[]; onClose: () => void }) {
  const [copied, setCopied] = useState<string | null>(null)

  const teams = useMemo(() => buildSquads(state, regs), [state, regs])
  const allText = tshirtAllMessage(teams)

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
            const text = tshirtMessage(t)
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
