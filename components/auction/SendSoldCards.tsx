'use client'

// After each sale, one "Share" button walks the desk through three sends, in order:
//   1. the player who was sold — WhatsApp chat with their number and a message with their card link
//   2. the JCL WhatsApp group — copies the message (card link shows as a big preview) and opens the
//      group from its invite link; paste and send. "Share image instead" uses the share sheet.
//   3. an Instagram story — a 9:16 card via the share sheet (pick Instagram → Story)
// Websites can't post into a WhatsApp group or an Instagram story by themselves, so steps 2 and 3
// hand the image to the phone's share sheet. Works best from a phone. Progress ticks live in this
// browser only.

import { useEffect, useMemo, useState } from 'react'
import { normName } from '@/lib/playerProfiles'

type Sale = { fullName: string; team: string; points: number; time: string }
type Reg = { fullName: string; contact: string | null }
type Step = 'player' | 'group' | 'story'
type Progress = Record<string, Partial<Record<Step, true>>>

const PROGRESS_KEY = 'jcl:sold-cards-progress:v2'
const OLD_SENT_KEY = 'jcl:sold-cards-sent:v1'
const STEPS: Array<{ id: Step; label: string }> = [
  { id: 'player', label: 'Player' },
  { id: 'group', label: 'JCL group' },
  { id: 'story', label: 'Insta story' },
]
const slugFor = (name: string) => normName(name).replace(/ /g, '-')
const phone10 = (v: string | null) => String(v || '').replace(/\D/g, '').slice(-10)
const firstName = (n: string) => {
  const w = n.trim().split(/\s+/)[0] || n
  return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
}
const titleCase = (n: string) => n.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
const version = (sale: Sale) => 'sold-' + (Date.parse(sale.time) || Date.now()).toString(36)
const cardUrl = (sale: Sale, origin: string) => `${origin}/card/${slugFor(sale.fullName)}?v=${version(sale)}`
const imageUrl = (sale: Sale, story = false) => `/api/card/${slugFor(sale.fullName)}?v=${version(sale)}${story ? '&format=story' : ''}`

export function soldMessage(sale: Sale, origin: string) {
  return [
    `🏏 *SOLD!* Congratulations ${firstName(sale.fullName)}! 🎉`,
    ``,
    `You've been bought by *${sale.team}* for *${sale.points} points* at the JCL 2026 auction.`,
    ``,
    `Here's your player card — share it with family & friends:`,
    cardUrl(sale, origin),
    ``,
    `– Team JCL Chandrapur`,
  ].join('\n')
}

export function groupMessage(sale: Sale, origin: string) {
  return [
    `🔨 *SOLD!* ${titleCase(sale.fullName)} goes to *${sale.team}* for *${sale.points} points*!`,
    ``,
    `Card: ${cardUrl(sale, origin)}`,
    `Guess the next price & win prizes: ${origin}/play`,
  ].join('\n')
}

async function toFile(src: string, name: string) {
  const blob = await (await fetch(src)).blob()
  return new File([blob], name, { type: blob.type || 'image/png' })
}

function download(file: File) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

export default function SendSoldCards({ sold, regs }: { sold: Record<string, { team: string; points: number; time: string }>; regs: Reg[] }) {
  const [progress, setProgress] = useState<Progress>({})
  const [origin, setOrigin] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [files, setFiles] = useState<Record<string, { card?: File; story?: File; error?: string }>>({})
  const [note, setNote] = useState<string | null>(null)
  const [groupLink, setGroupLink] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/auction/group-link', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setGroupLink(j?.link || null))
      .catch(() => {})
  }, [])

  useEffect(() => {
    setOrigin(window.location.origin)
    try {
      const saved: Progress = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}')
      // carry over "sent to player" ticks from the old one-button version
      const old: Record<string, true> = JSON.parse(localStorage.getItem(OLD_SENT_KEY) || '{}')
      for (const id of Object.keys(old)) saved[id] = { player: true, ...saved[id] }
      setProgress(saved)
    } catch {}
  }, [])

  const mark = (id: string, step: Step, on = true) => {
    setProgress((prev) => {
      const next = { ...prev, [id]: { ...prev[id] } }
      if (on) next[id]![step] = true
      else delete next[id]![step]
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(next))
      return next
    })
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

  // Fetch both images as soon as a row is opened, so the share sheet opens instantly on tap
  // (browsers only allow sharing straight after a tap, not after a slow download).
  useEffect(() => {
    const s = sales.find((x) => x.id === open)
    if (!s || files[s.id]) return
    const slug = slugFor(s.fullName)
    setFiles((f) => ({ ...f, [s.id]: {} }))
    Promise.all([toFile(imageUrl(s), `jcl-2026-${slug}.png`), toFile(imageUrl(s, true), `jcl-2026-${slug}-story.png`)])
      .then(([card, story]) => setFiles((f) => ({ ...f, [s.id]: { card, story } })))
      .catch(() => setFiles((f) => ({ ...f, [s.id]: { error: 'Could not load the card images' } })))
  }, [open, sales, files])

  if (!sales.length) return null
  const doneCount = (id: string) => STEPS.filter((st) => progress[id]?.[st.id]).length
  const pending = sales.filter((s) => doneCount(s.id) < STEPS.length).length
  const list = showAll ? sales : sales.slice(0, 5)

  const shareFile = async (file: File | undefined, text: string | undefined) => {
    if (!file) return 'loading'
    const data: ShareData = text ? { files: [file], text } : { files: [file] }
    if (navigator.canShare?.(data)) {
      try {
        await navigator.share(data)
        return 'shared'
      } catch (e: any) {
        return e?.name === 'AbortError' ? 'cancelled' : 'failed'
      }
    }
    return 'unsupported'
  }

  const openGroup = async (s: (typeof sales)[number]) => {
    if (!groupLink) return
    let copied = false
    try {
      await navigator.clipboard.writeText(groupMessage(s, origin))
      copied = true
    } catch {}
    const w = window.open(groupLink, '_blank', 'noopener')
    if (!w) window.location.href = groupLink
    setNote(copied ? 'Message copied — in the group, long-press the message box, Paste, and send.' : 'Could not copy the message automatically — use "Share image instead".')
    mark(s.id, 'group')
  }

  const run = async (s: (typeof sales)[number], step: Step, viaImage = false) => {
    setNote(null)
    const f = files[s.id] || {}
    if (step === 'player') {
      window.open(`https://wa.me/91${s.phone}?text=${encodeURIComponent(soldMessage(s, origin))}`, '_blank', 'noopener')
      mark(s.id, 'player')
      return
    }
    if (step === 'group' && groupLink && !viaImage) return openGroup(s)
    const msg = groupMessage(s, origin)
    const file = step === 'group' ? f.card : f.story
    const result = await shareFile(file, step === 'group' ? msg : undefined)
    if (result === 'loading') return setNote('Card is still loading — tap again in a second.')
    if (result === 'shared') return mark(s.id, step)
    if (result === 'cancelled') return
    // Desktop browsers can't hand images to WhatsApp / Instagram: download instead.
    if (file) download(file)
    if (step === 'group') {
      try {
        await navigator.clipboard.writeText(msg)
      } catch {}
      setNote('Card downloaded and message copied. Open the JCL group in WhatsApp, attach the image and paste. (On a phone this opens the share menu directly.)')
    } else {
      setNote('Story image downloaded. Instagram stories can only be posted from a phone — open this page on a phone to share straight to Instagram.')
    }
    mark(s.id, step)
  }

  return (
    <div className="card space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-lg font-semibold">Share SOLD cards</div>
          <div className="text-xs text-muted">Player on WhatsApp → JCL group → Instagram story. Best from a phone.</div>
        </div>
        <div className="text-sm text-muted">{pending ? `${pending} to share` : 'All shared ✓'}</div>
      </div>
      <ul className="space-y-2">
        {list.map((s, i) => {
          const n = doneCount(s.id)
          const isOpen = open === s.id
          const f = files[s.id]
          const ready = !!f?.card && !!f?.story
          return (
            <li key={s.id} className={`rounded-lg border p-2 ${i === 0 && n < 3 ? 'border-green-500/60 bg-green-500/10' : 'border-line'}`}>
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{s.fullName}</div>
                  <div className="truncate text-xs text-muted">
                    {s.team} · {s.points} pts · {s.phone ? `••••${s.phone.slice(-4)}` : 'no number'}
                  </div>
                </div>
                <a href={`/card/${slugFor(s.fullName)}`} target="_blank" rel="noopener" className="text-xs text-muted underline hover:text-fg">
                  card
                </a>
                <button
                  onClick={() => {
                    setNote(null)
                    setOpen(isOpen ? null : s.id)
                  }}
                  className={`rounded-lg px-3 py-2 text-sm font-semibold ${n === 3 ? 'border border-line text-muted' : 'bg-green-600 text-white hover:bg-green-500'}`}
                >
                  {n === 3 ? 'Shared ✓' : n ? `Share (${n}/3)` : 'Share'}
                </button>
              </div>
              {isOpen && (
                <div className="mt-2 space-y-2 border-t border-line pt-2">
                  <div className="grid grid-cols-3 gap-2">
                    {STEPS.map((st, k) => {
                      const done = !!progress[s.id]?.[st.id]
                      const disabled =
                        (st.id === 'player' && s.phone.length !== 10) || (st.id === 'story' && !ready) || (st.id === 'group' && !groupLink && !ready)
                      return (
                        <div key={st.id} className="flex flex-col items-stretch gap-1">
                          <button
                            disabled={disabled}
                            onClick={() => run(s, st.id)}
                            className={`rounded-lg px-2 py-2 text-sm font-semibold disabled:opacity-40 ${
                              done ? 'border border-green-500/50 text-green-300' : 'bg-surface-2 text-fg hover:bg-surface'
                            }`}
                          >
                            {done ? '✓ ' : `${k + 1}. `}
                            {st.label}
                          </button>
                          {done && (
                            <button onClick={() => mark(s.id, st.id, false)} className="text-[10px] text-muted hover:text-fg">
                              undo
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                  {groupLink && (
                    <button disabled={!ready} onClick={() => run(s, 'group', true)} className="text-xs text-muted underline hover:text-fg disabled:opacity-40">
                      Share image to the group instead
                    </button>
                  )}
                  {s.phone.length !== 10 && <div className="text-xs text-red-300">No phone number for this player — skip step 1.</div>}
                  {f?.error ? (
                    <div className="text-xs text-red-300">{f.error}</div>
                  ) : (
                    !ready && <div className="text-xs text-muted">Preparing card images…</div>
                  )}
                  {note && <div className="rounded-md bg-ink/60 p-2 text-xs text-muted">{note}</div>}
                </div>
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
