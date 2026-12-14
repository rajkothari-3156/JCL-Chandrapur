'use client'

// Admin: game participants — the /play auction prediction game and JCL Fantasy, in two tabs.

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Download, RefreshCw, Search } from 'lucide-react'
import { adminLogin, adminStatus } from '@/lib/adminClient'

type Fan = { phone: string; name: string; joinedAt: string | null; devices: number; predicted: number; points: number; qualified: boolean }
type Feed = { minToQualify: number; count: number; fans: Fan[] }
type FRow = { phone: string; name: string; savedAt: string | null; captain: string; vice: string; team: string[]; points: number; rank: number }
type FFeed = { scoring: boolean; rows: FRow[] }

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—'

export default function ParticipantsPage() {
  const [auth, setAuth] = useState<boolean | null>(null)
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [feed, setFeed] = useState<Feed | null>(null)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<'joined' | 'predicted' | 'points'>('joined')
  const [tab, setTab] = useState<'play' | 'fantasy'>('play')
  const [ffeed, setFfeed] = useState<FFeed | null>(null)
  const [open, setOpen] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await fetch('/api/fans/admin', { cache: 'no-store' })
    if (res.status === 401) return setAuth(false)
    setFeed(await res.json())
    const f = await fetch('/api/fantasy/admin?participants=1', { cache: 'no-store' })
    if (f.ok) setFfeed(await f.json())
  }, [])

  useEffect(() => {
    adminStatus().then((ok) => {
      setAuth(ok)
      if (ok) load()
    })
  }, [load])

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    const list = (feed?.fans || []).filter((f) => !term || f.name.toLowerCase().includes(term) || f.phone.includes(term))
    if (sort === 'predicted') return [...list].sort((a, b) => b.predicted - a.predicted)
    if (sort === 'points') return [...list].sort((a, b) => b.points - a.points)
    return list
  }, [feed, q, sort])

  const q2 = (v: string) => `"${String(v).replace(/"/g, '""')}"`
  const csv = () => {
    const head =
      tab === 'play' ? 'Name,Mobile,Joined,Predictions,Qualified,Points,Devices logged in' : 'Rank,Name,Mobile,Saved,Captain,Vice-captain,Points,Team'
    const body =
      tab === 'play'
        ? (feed?.fans || []).map((f) => [q2(f.name), f.phone, f.joinedAt || '', f.predicted, f.qualified ? 'Yes' : 'No', f.points, f.devices].join(','))
        : (ffeed?.rows || []).map((r) => [r.rank, q2(r.name), r.phone, r.savedAt || '', q2(r.captain), q2(r.vice), r.points, q2(r.team.join('; '))].join(','))
    const url = URL.createObjectURL(new Blob([[head, ...body].join('\n')], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = tab === 'play' ? 'jcl-play-participants.csv' : 'jcl-fantasy-participants.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  if (auth === null) return null
  if (!auth)
    return (
      <main className="mx-auto max-w-sm px-4 py-16">
        <form
          className="card space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            const r = await adminLogin('admin', password)
            if (!r.ok) return setErr(r.error || 'Incorrect password')
            setAuth(true)
            load()
          }}
        >
          <div className="font-display text-3xl">Game participants</div>
          <input type="password" className="input w-full" placeholder="Admin password" value={password} onChange={(e) => setPassword(e.target.value)} />
          {err && <div className="text-sm text-red-300">{err}</div>}
          <button className="btn-primary w-full">Log in</button>
        </form>
      </main>
    )

  const fans = feed?.fans || []
  const qualified = fans.filter((f) => f.qualified).length
  const started = fans.filter((f) => f.predicted > 0).length

  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/auction?tab=setup" className="text-sm text-muted hover:text-fg">
            ← Auction admin
          </Link>
          <h1 className="font-display text-5xl tracking-display">Game participants</h1>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="btn-secondary flex items-center gap-1 text-sm">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button onClick={csv} className="btn-secondary flex items-center gap-1 text-sm">
            <Download className="h-4 w-4" /> Download CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 rounded-lg bg-surface-2 p-1 text-sm font-semibold sm:w-96">
        {([
          ['play', `Auction predictions (${fans.length})`],
          ['fantasy', `Fantasy league (${ffeed?.rows.length ?? 0})`],
        ] as const).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-md py-2 ${tab === k ? 'bg-gold text-ink' : 'text-muted hover:text-fg'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'fantasy' ? (
        <FantasyTable feed={ffeed} q={q} setQ={setQ} open={open} setOpen={setOpen} />
      ) : (
      <>
      <div className="grid grid-cols-3 gap-3">
        {[
          ['Joined', fans.length],
          ['Started predicting', started],
          [`Qualified (${feed?.minToQualify ?? 30}+)`, qualified],
        ].map(([label, n]) => (
          <div key={label} className="card text-center">
            <div className="font-display text-4xl text-gold">{n}</div>
            <div className="text-xs uppercase tracking-wider text-muted">{label}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <label className="flex flex-1 items-center gap-2 rounded-md border border-line bg-surface-2 px-3">
          <Search className="h-4 w-4 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or number" className="w-full bg-transparent py-2 text-sm outline-none" />
        </label>
        <select value={sort} onChange={(e) => setSort(e.target.value as any)} className="rounded-md border border-line bg-surface-2 px-2 text-sm">
          <option value="joined">Newest first</option>
          <option value="predicted">Most predictions</option>
          <option value="points">Most points</option>
        </select>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wider text-muted">
            <tr className="border-b border-line">
              <th className="px-4 py-2">#</th>
              <th className="px-4 py-2">Name</th>
              <th className="px-4 py-2">Mobile</th>
              <th className="px-4 py-2">Joined</th>
              <th className="px-4 py-2 text-right">Predictions</th>
              <th className="px-4 py-2 text-right">Points</th>
              <th className="px-4 py-2 text-right">Logged in on</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((f, i) => (
              <tr key={f.phone} className="border-b border-line/50 odd:bg-surface-2/40">
                <td className="px-4 py-2 text-muted">{i + 1}</td>
                <td className="px-4 py-2 font-semibold">{f.name}</td>
                <td className="px-4 py-2">
                  <a href={`https://wa.me/91${f.phone}`} target="_blank" rel="noreferrer" className="hover:text-gold">
                    {f.phone}
                  </a>
                </td>
                <td className="px-4 py-2 text-muted">{when(f.joinedAt)}</td>
                <td className="px-4 py-2 text-right">
                  <span className={f.qualified ? 'font-semibold text-brand-soft' : ''}>{f.predicted}</span>
                  {f.qualified && <span className="ml-1 text-xs text-brand-soft">✓</span>}
                </td>
                <td className="px-4 py-2 text-right font-semibold text-gold">{f.points}</td>
                <td className="px-4 py-2 text-right text-muted">
                  {f.devices} {f.devices === 1 ? 'device' : 'devices'}
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted">
                  {fans.length ? 'No one matches that search.' : 'No one has joined yet.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      </>
      )}
    </main>
  )
}

function FantasyTable({ feed, q, setQ, open, setOpen }: { feed: FFeed | null; q: string; setQ: (s: string) => void; open: string | null; setOpen: (s: string | null) => void }) {
  const all = feed?.rows || []
  const term = q.trim().toLowerCase()
  const rows = all.filter((r) => !term || r.name.toLowerCase().includes(term) || r.phone.includes(term))
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        {[
          ['Teams saved', all.length],
          [feed?.scoring ? 'Top score' : 'Points', feed?.scoring ? all[0]?.points ?? 0 : 'after 1st match'],
        ].map(([label, n]) => (
          <div key={String(label)} className="card text-center">
            <div className="font-display text-4xl text-gold">{n}</div>
            <div className="text-xs uppercase tracking-wider text-muted">{label}</div>
          </div>
        ))}
      </div>
      <label className="flex items-center gap-2 rounded-md border border-line bg-surface-2 px-3">
        <Search className="h-4 w-4 text-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or number" className="w-full bg-transparent py-2 text-sm outline-none" />
      </label>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wider text-muted">
            <tr className="border-b border-line">
              <th className="px-4 py-2">Rank</th>
              <th className="px-4 py-2">Name</th>
              <th className="px-4 py-2">Mobile</th>
              <th className="px-4 py-2">Saved</th>
              <th className="px-4 py-2">Captain / Vice</th>
              <th className="px-4 py-2 text-right">Points</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Fragment key={r.phone}>
                <tr className="border-b border-line/50 odd:bg-surface-2/40">
                  <td className="px-4 py-2 text-muted">{feed?.scoring ? r.rank : '—'}</td>
                  <td className="px-4 py-2 font-semibold">{r.name}</td>
                  <td className="px-4 py-2">
                    <a href={`https://wa.me/91${r.phone}`} target="_blank" rel="noreferrer" className="hover:text-gold">
                      {r.phone}
                    </a>
                  </td>
                  <td className="px-4 py-2 text-muted">{when(r.savedAt)}</td>
                  <td className="px-4 py-2">
                    {r.captain} <span className="text-muted">/ {r.vice}</span>
                  </td>
                  <td className="px-4 py-2 text-right font-semibold text-gold">{r.points}</td>
                  <td className="px-4 py-2 text-right">
                    <button className="text-xs text-muted underline" onClick={() => setOpen(open === r.phone ? null : r.phone)}>
                      {open === r.phone ? 'Hide team' : 'Team'}
                    </button>
                  </td>
                </tr>
                {open === r.phone && (
                  <tr className="border-b border-line/50">
                    <td colSpan={7} className="px-4 py-2 text-muted">
                      {r.team.join(' · ')}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted">
                  {all.length ? 'No one matches that search.' : 'No fantasy teams saved yet — picking opens when the auction begins.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}
