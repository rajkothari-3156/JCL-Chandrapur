'use client'

// One screen to set up the league: teams, budgets, owners, base players (one below 35, one 35+) and
// the money rules. Saved in a single request so the server can validate everything together.

import { useEffect, useMemo, useState } from 'react'
import { AuctionSettings, DEFAULT_SETTINGS, normKey, Retention, SLOT_LABEL } from '@/lib/auctionRules'
import { SEASON_TEAMS, teamInitials, teamLogo } from '@/lib/teams'

type Reg = { fullName: string; age: string | number | null }
type Row = { id: number; name: string; budget: number; owner: string; ownerPlaying: boolean; below35: string; plus35: string; bought: number }
type State = {
  teams: Record<string, { budget: number; players: unknown[] }>
  owners?: Record<string, { name: string; playing: boolean }>
  retentions?: Record<string, Retention[]>
  settings?: Partial<AuctionSettings>
}

let nextId = 1
const DEFAULT_BUDGET = 11000

function rowsFromState(state: State | null): Row[] {
  const teams = Object.keys(state?.teams || {})
  if (!teams.length)
    return SEASON_TEAMS.map((t) => ({
      id: nextId++,
      name: t.name,
      budget: DEFAULT_BUDGET,
      owner: t.owner?.name || '',
      ownerPlaying: !!t.owner?.playing,
      below35: t.below35,
      plus35: t.plus35,
      bought: 0,
    }))
  return teams.map((name) => {
    const rets = state?.retentions?.[name] || []
    const pick = (slot: 'below35' | '35plus', i: number) => rets.find((r) => r.category === slot)?.fullName || (!rets.some((r) => r.category) ? rets[i]?.fullName : '') || ''
    return {
      id: nextId++,
      name,
      budget: state!.teams[name].budget,
      owner: state?.owners?.[name]?.name || '',
      ownerPlaying: !!state?.owners?.[name]?.playing,
      below35: pick('below35', 0),
      plus35: pick('35plus', 1),
      bought: (state!.teams[name].players || []).length,
    }
  })
}

export default function TeamSetup({
  state,
  regs,
  save,
}: {
  state: State | null
  regs: Reg[]
  save: (teams: unknown[], settings: AuctionSettings) => Promise<boolean>
}) {
  const [rows, setRows] = useState<Row[]>(() => rowsFromState(state))
  const [settings, setSettings] = useState<AuctionSettings>({ ...DEFAULT_SETTINGS, ...(state?.settings || {}) })
  const [dirty, setDirty] = useState(!Object.keys(state?.teams || {}).length)
  const [saving, setSaving] = useState(false)

  // pick up changes made elsewhere (e.g. another admin) as long as nothing is being edited here
  useEffect(() => {
    if (dirty) return
    setRows(rowsFromState(state))
    setSettings({ ...DEFAULT_SETTINGS, ...(state?.settings || {}) })
  }, [state]) // eslint-disable-line react-hooks/exhaustive-deps

  const ageOf = useMemo(() => {
    const m = new Map<string, number | null>()
    for (const r of regs) {
      const n = typeof r.age === 'number' ? r.age : parseInt(String(r.age ?? ''), 10)
      m.set(normKey(r.fullName), Number.isFinite(n) ? n : null)
    }
    return m
  }, [regs])

  const edit = (id: number, patch: Partial<Row>) => {
    setDirty(true)
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }

  // duplicate base players across the form
  const dupes = useMemo(() => {
    const count = new Map<string, number>()
    for (const r of rows) for (const p of [r.below35, r.plus35]) if (p.trim()) count.set(normKey(p), (count.get(normKey(p)) || 0) + 1)
    return new Set(Array.from(count).filter(([, n]) => n > 1).map(([k]) => k))
  }, [rows])

  const hint = (player: string, slot: 'below35' | '35plus') => {
    if (!player.trim()) return null
    const k = normKey(player)
    if (dupes.has(k)) return { bad: true, text: 'Also a base player in another team' }
    if (!ageOf.has(k)) return { bad: false, text: 'Not registered — no photo/stats' }
    const age = ageOf.get(k)
    if (age == null) return null
    if (slot === '35plus' && age < 35) return { bad: true, text: `Age ${age} — not 35+` }
    if (slot === 'below35' && age >= 35) return { bad: true, text: `Age ${age} — not below 35` }
    return { bad: false, text: `Age ${age} ✓` }
  }

  const submit = async () => {
    setSaving(true)
    const ok = await save(
      rows.map((r) => ({
        name: r.name.trim(),
        budget: r.budget,
        owner: { name: r.owner.trim(), playing: r.ownerPlaying },
        base: { below35: r.below35.trim(), '35plus': r.plus35.trim() },
      })),
      settings
    )
    setSaving(false)
    if (ok) setDirty(false)
  }

  const num = (v: string) => (v === '' ? 0 : Math.max(0, parseInt(v, 10) || 0))
  const input = 'w-full input'

  return (
    <div className="card p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="font-display text-2xl tracking-display text-fg">Teams & base players</div>
        <div className="flex items-center gap-3">
          {dirty && <span className="text-sm text-gold">Unsaved changes</span>}
          <button
            type="button"
            onClick={() => {
              setRows(rowsFromState(state))
              setSettings({ ...DEFAULT_SETTINGS, ...(state?.settings || {}) })
              setDirty(false)
            }}
            disabled={!dirty || !Object.keys(state?.teams || {}).length}
            className="btn-secondary text-sm disabled:opacity-40"
          >
            Discard
          </button>
          <button type="button" onClick={submit} disabled={saving || !dirty} className="btn-primary disabled:opacity-50">
            {saving ? 'Saving…' : 'Save setup'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {(
          [
            ['squadSize', 'Minimum squad size (incl. base players)'],
            ['minBid', 'Minimum bid'],
            ['feeBelow35', `Base fee · ${SLOT_LABEL.below35}`],
            ['fee35', `Base fee · ${SLOT_LABEL['35plus']}`],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="block">
            <span className="mb-1 block text-sm text-muted">{label}</span>
            <input
              type="number"
              min={0}
              value={settings[k]}
              onChange={(e) => {
                setDirty(true)
                setSettings({ ...settings, [k]: num(e.target.value) })
              }}
              onWheel={(e) => e.currentTarget.blur()}
              className={input}
            />
          </label>
        ))}
      </div>

      <datalist id="setupPlayers">
        {regs.map((r) => (
          <option key={r.fullName} value={r.fullName} />
        ))}
      </datalist>

      <div className="grid gap-4 lg:grid-cols-2">
        {rows.map((r) => {
          const logo = teamLogo(r.name)
          return (
            <div key={r.id} className="rounded-xl border border-line bg-surface-2 p-4 space-y-3">
              <div className="flex items-center gap-3">
                {logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logo} alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover" />
                ) : (
                  <div className="grid h-14 w-14 shrink-0 place-items-center rounded-lg bg-surface font-display text-xl text-muted">{teamInitials(r.name) || '?'}</div>
                )}
                <input value={r.name} onChange={(e) => edit(r.id, { name: e.target.value })} placeholder="Team name" className={`${input} font-semibold`} />
                <button
                  type="button"
                  disabled={r.bought > 0}
                  title={r.bought > 0 ? 'This team has bought players' : 'Remove team'}
                  onClick={() => {
                    setDirty(true)
                    setRows((rs) => rs.filter((x) => x.id !== r.id))
                  }}
                  className="rounded-md px-2 py-1 text-xl text-muted hover:text-red-400 disabled:opacity-30"
                  aria-label={`Remove ${r.name}`}
                >
                  ×
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    ['below35', `Base player · ${SLOT_LABEL.below35}`, 'below35'],
                    ['plus35', `Base player · ${SLOT_LABEL['35plus']}`, '35plus'],
                  ] as const
                ).map(([field, label, slot]) => {
                  const h = hint(r[field], slot)
                  return (
                    <label key={field} className="block">
                      <span className="mb-1 block text-sm text-muted">{label}</span>
                      <input list="setupPlayers" value={r[field]} onChange={(e) => edit(r.id, { [field]: e.target.value } as Partial<Row>)} placeholder="Type to search" className={input} />
                      {h && <span className={`mt-1 block text-xs ${h.bad ? 'text-red-300' : 'text-muted'}`}>{h.text}</span>}
                    </label>
                  )
                })}
                <label className="block">
                  <span className="mb-1 block text-sm text-muted">Owner (optional)</span>
                  <input list="setupPlayers" value={r.owner} onChange={(e) => edit(r.id, { owner: e.target.value })} className={input} />
                  {r.owner.trim() && (
                    <span className="mt-1 flex items-center gap-2 text-xs text-muted">
                      <input type="checkbox" checked={r.ownerPlaying} onChange={(e) => edit(r.id, { ownerPlaying: e.target.checked })} /> Owner plays
                    </span>
                  )}
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm text-muted">Budget</span>
                  <input type="number" min={0} value={r.budget} onChange={(e) => edit(r.id, { budget: num(e.target.value) })} onWheel={(e) => e.currentTarget.blur()} className={input} />
                  {r.bought > 0 && <span className="mt-1 block text-xs text-muted">{r.bought} bought so far</span>}
                </label>
              </div>
            </div>
          )
        })}
      </div>

      <button
        type="button"
        onClick={() => {
          setDirty(true)
          setRows((rs) => [...rs, { id: nextId++, name: '', budget: rs[0]?.budget ?? DEFAULT_BUDGET, owner: '', ownerPlaying: false, below35: '', plus35: '', bought: 0 }])
        }}
        className="btn-secondary text-sm"
      >
        + Add team
      </button>
      <p className="text-xs text-muted">
        A playing owner should also be entered as one of the team&apos;s base players. Removing a base player puts them back into the auction pool.
      </p>
    </div>
  )
}
