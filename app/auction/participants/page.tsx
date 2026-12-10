'use client'

// Admin: everyone who has joined the /play prediction game.

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Download, RefreshCw, Search } from 'lucide-react'
import { adminLogin, adminStatus } from '@/lib/adminClient'

type Fan = { phone: string; name: string; joinedAt: string | null; devices: number; predicted: number; points: number; qualified: boolean }
type Feed = { minToQualify: number; count: number; fans: Fan[] }

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—'

export default function ParticipantsPage() {
  const [auth, setAuth] = useState<boolean | null>(null)
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [feed, setFeed] = useState<Feed | null>(null)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<'joined' | 'predicted' | 'points'>('joined')

  const load = useCallback(async () => {
    const res = await fetch('/api/fans/admin', { cache: 'no-store' })
    if (res.status === 401) return setAuth(false)
    setFeed(await res.json())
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

  const csv = () => {
    const head = 'Name,Mobile,Joined,Predictions,Qualified,Points,Devices logged in'
    const body = (feed?.fans || []).map((f) =>
      [`"${f.name.replace(/"/g, '""')}"`, f.phone, f.joinedAt || '', f.predicted, f.qualified ? 'Yes' : 'No', f.points, f.devices].join(','),
    )
    const url = URL.createObjectURL(new Blob([[head, ...body].join('\n')], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'jcl-play-participants.csv'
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
          <div className="font-display text-3xl">Participants</div>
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
          <h1 className="font-display text-5xl tracking-display">JCL Play participants</h1>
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
    </main>
  )
}
