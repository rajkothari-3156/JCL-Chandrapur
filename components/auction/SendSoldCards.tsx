'use client'

// After each sale, send the player their SOLD card as an image (no link) with a link to the Play game.
// "Send card" opens that player's own WhatsApp chat with the message typed in and the card copied, so
// you paste the image and send ("Share…" opens the phone's share sheet instead). The JCL WhatsApp group
// gets one message per set: every card from that set plus a summary. Progress ticks live in this browser only.

import { useEffect, useMemo, useRef, useState } from 'react'
import { normName } from '@/lib/playerProfiles'

type Sold = Record<string, { team: string; points: number; time: string; set?: number }>
type Reg = { fullName: string; contact: string | null }
type Sale = { fullName: string; team: string; points: number; time: string; set: number | null; phone: string; id: string }

const PROGRESS_KEY = 'jcl:sold-cards-progress:v3'
const SETS_KEY = 'jcl:set-group-shared:v1'
const slugFor = (name: string) => normName(name).replace(/ /g, '-')
const phone10 = (v: string | null) => String(v || '').replace(/\D/g, '').slice(-10)
const firstName = (n: string) => {
  const w = n.trim().split(/\s+/)[0] || n
  return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
}
const titleCase = (n: string) => n.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
const version = (sale: { time: string }) => 'sold-' + (Date.parse(sale.time) || Date.now()).toString(36)
const imageUrl = (sale: { fullName: string; time: string }) => `/api/card/${slugFor(sale.fullName)}?v=${version(sale)}`

export function soldMessage(sale: { fullName: string; team: string; points: number }, origin: string) {
  return [
    `🏏 *SOLD!* Congratulations ${firstName(sale.fullName)}! 🎉`,
    ``,
    `You've been bought by *${sale.team}* for *${sale.points} points* at the JCL 2026 auction. Your player card is attached — share it with family & friends!`,
    ``,
    `Guess the next prices live & win prizes: ${origin}/play`,
    ``,
    `– Team JCL Chandrapur`,
  ].join('\n')
}

export function setMessage(no: number | null, sales: Array<{ fullName: string; team: string; points: number }>, origin: string) {
  return [
    `🔨 *${no ? `SET ${no}` : 'AUCTION'} RESULTS* – JCL 2026`,
    ``,
    ...sales.map((s) => `• ${titleCase(s.fullName)} → *${s.team}* · ${s.points}`),
    ``,
    `Guess the next prices live & win prizes: ${origin}/play`,
  ].join('\n')
}

type Card = { jpg: File; png: Blob }

/** The card is drawn as PNG (what the clipboard takes); shared files go as JPEG (smaller, shows as a photo). */
async function cardOf(src: string, name: string): Promise<Card> {
  const blob = await (await fetch(src)).blob()
  const png = blob.type === 'image/png' ? blob : null
  const bmp = await createImageBitmap(blob)
  const c = document.createElement('canvas')
  c.width = bmp.width
  c.height = bmp.height
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(bmp, 0, 0)
  const jpg = await new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error('JPEG failed'))), 'image/jpeg', 0.9))
  const pngOut = png || (await new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error('PNG failed'))), 'image/png')))
  return { jpg: new File([jpg], name, { type: 'image/jpeg' }), png: pngOut }
}

function download(file: File) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

async function share(files: File[], text: string): Promise<'shared' | 'cancelled' | 'unsupported' | 'failed'> {
  const data: ShareData = { files, text }
  if (!navigator.canShare?.(data)) return 'unsupported'
  try {
    await navigator.share(data)
    return 'shared'
  } catch (e: any) {
    return e?.name === 'AbortError' ? 'cancelled' : 'failed'
  }
}

export default function SendSoldCards({ sold, regs, currentSet }: { sold: Sold; regs: Reg[]; currentSet: number | null }) {
  const [sent, setSent] = useState<Record<string, true>>({})
  const [setsShared, setSetsShared] = useState<Record<string, true>>({})
  const [origin, setOrigin] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [cards, setCards] = useState<Record<string, Card | 'error'>>({})
  const started = useRef(new Set<string>())
  const [note, setNote] = useState<string | null>(null)
  const [groupLink, setGroupLink] = useState<string | null>(null)

  useEffect(() => {
    setOrigin(window.location.origin)
    try {
      setSent(JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}'))
      setSetsShared(JSON.parse(localStorage.getItem(SETS_KEY) || '{}'))
    } catch {}
    fetch('/api/auction/group-link', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setGroupLink(j?.link || null))
      .catch(() => {})
  }, [])

  const tick = (key: string, store: string, set: (f: (p: Record<string, true>) => Record<string, true>) => void, on: boolean) =>
    set((prev) => {
      const next = { ...prev }
      if (on) next[key] = true
      else delete next[key]
      localStorage.setItem(store, JSON.stringify(next))
      return next
    })

  const contactOf = useMemo(() => {
    const m = new Map<string, string>()
    for (const r of regs) if (r.contact) m.set(normName(r.fullName), r.contact)
    return m
  }, [regs])

  const sales: Sale[] = useMemo(
    () =>
      Object.entries(sold || {})
        .map(([key, s]) => {
          const reg = regs.find((r) => normName(r.fullName) === key || r.fullName.toLowerCase().replace(/\s+/g, ' ').trim() === key)
          const fullName = reg?.fullName || key
          return { fullName, team: s.team, points: s.points, time: s.time, set: s.set ?? null, phone: phone10(contactOf.get(normName(fullName)) || null), id: `${key}|${s.time}` }
        })
        .sort((a, b) => Date.parse(b.time) - Date.parse(a.time)),
    [sold, regs, contactOf]
  )

  // Make the JPEGs ahead of time: browsers only open the share sheet straight after a tap.
  useEffect(() => {
    for (const s of sales.slice(0, 30)) {
      if (started.current.has(s.id)) continue
      started.current.add(s.id)
      cardOf(imageUrl(s), `jcl-2026-${slugFor(s.fullName)}.jpg`)
        .then((f) => setCards((c) => ({ ...c, [s.id]: f })))
        .catch(() => setCards((c) => ({ ...c, [s.id]: 'error' })))
    }
  }, [sales])

  const sets = useMemo(() => {
    const m = new Map<string, Sale[]>()
    for (const s of sales) {
      const k = s.set ? String(s.set) : 'other'
      m.set(k, [...(m.get(k) || []), s])
    }
    return Array.from(m.entries())
      .map(([k, list]) => ({ key: k, no: k === 'other' ? null : Number(k), list: [...list].sort((a, b) => Date.parse(a.time) - Date.parse(b.time)) }))
      .sort((a, b) => (b.no ?? 0) - (a.no ?? 0))
  }, [sales])

  if (!sales.length) return null
  const cardFor = (s: Sale) => (cards[s.id] && cards[s.id] !== 'error' ? (cards[s.id] as Card) : null)
  const fileOf = (s: Sale) => cardFor(s)?.jpg || null
  const chatLink = (s: Sale) => `https://wa.me/91${s.phone}?text=${encodeURIComponent(soldMessage(s, origin))}`

  /** Runs inside the tap on the chat link: copy the card, then the link itself opens the player's chat. */
  const openChat = (s: Sale) => {
    setNote(null)
    const card = cardFor(s)
    if (!card) return
    const name = firstName(s.fullName)
    let copy: Promise<void>
    try {
      copy = navigator.clipboard.write([new ClipboardItem({ 'image/png': card.png })])
    } catch (e) {
      copy = Promise.reject(e)
    }
    copy
      .then(() => setNote(`Card copied. In ${name}'s chat, paste it (long-press the message box → Paste, or Ctrl/Cmd+V on a laptop), then send.`))
      .catch(() => {
        download(card.jpg)
        setNote(`Card saved as ${card.jpg.name}. In ${name}'s chat, attach it from your photos/downloads, then send.`)
      })
    tick(s.id, PROGRESS_KEY, setSent, true)
  }

  const sendPlayer = async (s: Sale) => {
    setNote(null)
    const file = fileOf(s)
    if (!file) return setNote('Card is still being prepared — tap again in a second.')
    const msg = soldMessage(s, origin)
    const r = await share([file], msg)
    if (r === 'cancelled') return
    if (r === 'shared') return tick(s.id, PROGRESS_KEY, setSent, true)
    // Laptop: download the JPEG and open the player's chat with the message typed in.
    download(file)
    if (s.phone.length === 10) window.open(`https://wa.me/91${s.phone}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener')
    setNote(`Card downloaded. In ${firstName(s.fullName)}'s chat, attach ${file.name} and send.`)
    tick(s.id, PROGRESS_KEY, setSent, true)
  }

  const sendSet = async (g: { key: string; no: number | null; list: Sale[] }) => {
    setNote(null)
    const files = g.list.map(fileOf)
    if (files.some((f) => !f)) return setNote('Cards are still being prepared — tap again in a second.')
    const msg = setMessage(g.no, g.list, origin)
    const r = await share(files as File[], msg)
    if (r === 'cancelled') return
    if (r === 'shared') return tick(g.key, SETS_KEY, setSetsShared, true)
    for (const f of files as File[]) download(f)
    let copied = false
    try {
      await navigator.clipboard.writeText(msg)
      copied = true
    } catch {}
    if (groupLink) window.open(groupLink, '_blank', 'noopener')
    setNote(`${files.length} card${files.length === 1 ? '' : 's'} downloaded${copied ? ' and the message copied' : ''}. In the JCL group, attach the images${copied ? ' and paste the message' : ''}.`)
    tick(g.key, SETS_KEY, setSetsShared, true)
  }

  const list = showAll ? sales : sales.slice(0, 5)
  const pending = sales.filter((s) => !sent[s.id]).length

  return (
    <div className="card space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-lg font-semibold">Share SOLD cards</div>
          <div className="text-xs text-muted">Send card opens the player's WhatsApp chat with the card copied: paste it and send · one message per set to the JCL group.</div>
        </div>
        <div className="text-sm text-muted">{pending ? `${pending} player${pending === 1 ? '' : 's'} to send` : 'All players sent ✓'}</div>
      </div>

      <div>
        <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">To each player</div>
        <ul className="space-y-2">
          {list.map((s, i) => {
            const done = !!sent[s.id]
            const ready = !!fileOf(s)
            return (
              <li key={s.id} className={`flex items-center gap-3 rounded-lg border p-2 ${i === 0 && !done ? 'border-green-500/60 bg-green-500/10' : 'border-line'}`}>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{s.fullName}</div>
                  <div className="truncate text-xs text-muted">
                    {s.set ? `Set ${s.set} · ` : ''}
                    {s.team} · {s.points} pts · {s.phone ? `••••${s.phone.slice(-4)}` : 'no number'}
                  </div>
                </div>
                {done && (
                  <button onClick={() => tick(s.id, PROGRESS_KEY, setSent, false)} className="text-[10px] text-muted hover:text-fg">
                    undo
                  </button>
                )}
                {s.phone.length === 10 && ready && (
                  <button onClick={() => sendPlayer(s)} className="text-xs text-muted underline-offset-2 hover:text-fg hover:underline" title="Open the share sheet instead">
                    Share…
                  </button>
                )}
                {s.phone.length === 10 && ready ? (
                  <a
                    href={chatLink(s)}
                    target="_blank"
                    rel="noopener"
                    onClick={() => openChat(s)}
                    className={`rounded-lg px-3 py-2 text-sm font-semibold ${done ? 'border border-line text-muted' : 'bg-green-600 text-white hover:bg-green-500'}`}
                  >
                    {done ? 'Sent ✓' : 'Send card'}
                  </a>
                ) : (
                  <button
                    disabled={!ready}
                    onClick={() => sendPlayer(s)}
                    className={`rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-40 ${done ? 'border border-line text-muted' : 'bg-green-600 text-white hover:bg-green-500'}`}
                  >
                    {cards[s.id] === 'error' ? 'Card failed' : !ready ? 'Preparing…' : done ? 'Sent ✓' : 'Share card'}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
        {sales.length > 5 && (
          <button onClick={() => setShowAll(!showAll)} className="mt-1 text-sm text-muted hover:text-fg">
            {showAll ? 'Show latest 5' : `Show all ${sales.length}`}
          </button>
        )}
      </div>

      <div>
        <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">To the JCL group · one per set</div>
        <ul className="space-y-2">
          {sets.map((g) => {
            const done = !!setsShared[g.key]
            const live = g.no !== null && g.no === currentSet
            return (
              <li key={g.key} className="flex items-center gap-3 rounded-lg border border-line p-2">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">
                    {g.no ? `Set ${g.no}` : 'Sold outside a set'}
                    {live && <span className="ml-2 text-xs font-normal text-gold">in progress</span>}
                  </div>
                  <div className="truncate text-xs text-muted">
                    {g.list.map((s) => firstName(s.fullName)).join(', ')} · {g.list.length} card{g.list.length === 1 ? '' : 's'}
                  </div>
                </div>
                {done && (
                  <button onClick={() => tick(g.key, SETS_KEY, setSetsShared, false)} className="text-[10px] text-muted hover:text-fg">
                    undo
                  </button>
                )}
                <button
                  onClick={() => sendSet(g)}
                  className={`rounded-lg px-3 py-2 text-sm font-semibold ${done ? 'border border-line text-muted' : live ? 'bg-surface-2 text-fg hover:bg-surface' : 'bg-green-600 text-white hover:bg-green-500'}`}
                >
                  {done ? 'Shared ✓' : 'Share set'}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      {note && <div className="rounded-md bg-ink/60 p-2 text-xs text-muted">{note}</div>}
    </div>
  )
}
