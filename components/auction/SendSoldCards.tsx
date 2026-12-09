'use client'

// After each sale: one tap opens WhatsApp with the player's number and a message containing their
// SOLD card. Sent from the desk's own WhatsApp (free, no Business API). "Sent" ticks live in this
// browser only.

import { useEffect, useMemo, useState } from 'react'
import { normName } from '@/lib/playerProfiles'

type Sale = { fullName: string; team: string; points: number; time: string }
type Reg = { fullName: string; contact: string | null }

const SENT_KEY = 'jcl:sold-cards-sent:v1'
const slugFor = (name: string) => normName(name).replace(/ /g, '-')
const phone10 = (v: string | null) => String(v || '').replace(/\D/g, '').slice(-10)
const firstName = (n: string) => {
  const w = n.trim().split(/\s+/)[0] || n
  return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
}

export function soldMessage(sale: Sale, origin: string) {
  const v = 'sold-' + (Date.parse(sale.time) || Date.now()).toString(36)
  return [
    `🏏 *SOLD!* Congratulations ${firstName(sale.fullName)}! 🎉`,
    ``,
    `You've been bought by *${sale.team}* for *${sale.points} points* at the JCL 2026 auction.`,
    ``,
    `Here's your player card — share it with family & friends:`,
    `${origin}/card/${slugFor(sale.fullName)}?v=${v}`,
    ``,
    `– Team JCL Chandrapur`,
  ].join('\n')
}

export default function SendSoldCards({ sold, regs }: { sold: Record<string, { team: string; points: number; time: string }>; regs: Reg[] }) {
  const [sent, setSent] = useState<Record<string, true>>({})
  const [origin, setOrigin] = useState('')
  const [showAll, setShowAll] = useState(false)
  useEffect(() => {
    setOrigin(window.location.origin)
    try {
      setSent(JSON.parse(localStorage.getItem(SENT_KEY) || '{}'))
    } catch {}
  }, [])
  const mark = (id: string, on: boolean) => {
    const next = { ...sent }
    if (on) next[id] = true
    else delete next[id]
    setSent(next)
    localStorage.setItem(SENT_KEY, JSON.stringify(next))
  }

  const contactOf = useMemo(() => {
    const m = new Map<string, string>()
    for (const r of regs) if (r.contact) m.set(normName(r.fullName), r.contact)
    return m
  }, [regs])

  const sales = useMemo(
    () =>
      Object.entries(sold || {})
        .map(([key, s]) => {
          const reg = regs.find((r) => normName(r.fullName) === key || r.fullName.toLowerCase().replace(/\s+/g, ' ').trim() === key)
          const fullName = reg?.fullName || key
          return { fullName, team: s.team, points: s.points, time: s.time, phone: phone10(contactOf.get(normName(fullName)) || null), id: `${key}|${s.time}` }
        })
        .sort((a, b) => Date.parse(b.time) - Date.parse(a.time)),
    [sold, regs, contactOf]
  )
  if (!sales.length) return null
  const pending = sales.filter((s) => !sent[s.id]).length
  const list = showAll ? sales : sales.slice(0, 5)

  return (
    <div className="card space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-lg font-semibold">Send SOLD cards on WhatsApp</div>
        <div className="text-sm text-muted">{pending ? `${pending} to send` : 'All sent ✓'}</div>
      </div>
      <ul className="space-y-2">
        {list.map((s, i) => {
          const done = !!sent[s.id]
          const href = s.phone.length === 10 ? `https://wa.me/91${s.phone}?text=${encodeURIComponent(soldMessage(s, origin))}` : null
          return (
            <li key={s.id} className={`flex items-center gap-3 rounded-lg border p-2 ${i === 0 && !done ? 'border-green-500/60 bg-green-500/10' : 'border-line'}`}>
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{s.fullName}</div>
                <div className="truncate text-xs text-muted">
                  {s.team} · {s.points} pts · {s.phone ? `••••${s.phone.slice(-4)}` : 'no number'}
                </div>
              </div>
              <a href={`/card/${slugFor(s.fullName)}`} target="_blank" rel="noopener" className="text-xs text-muted underline hover:text-fg">
                card
              </a>
              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener"
                  onClick={() => mark(s.id, true)}
                  className={`rounded-lg px-3 py-2 text-sm font-semibold ${done ? 'border border-line text-muted' : 'bg-green-600 text-white hover:bg-green-500'}`}
                >
                  {done ? 'Sent ✓ (again)' : 'Send on WhatsApp'}
                </a>
              ) : (
                <span className="text-xs text-red-300">No phone</span>
              )}
              {done && (
                <button onClick={() => mark(s.id, false)} className="text-xs text-muted hover:text-fg" title="Mark as not sent">
                  undo
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {sales.length > 5 && (
        <button onClick={() => setShowAll(!showAll)} className="text-sm text-muted hover:text-fg">
          {showAll ? 'Show latest 5' : `Show all ${sales.length}`}
        </button>
      )}
    </div>
  )
}
