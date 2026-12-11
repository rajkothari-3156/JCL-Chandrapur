'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Navbar from '@/components/layout/Navbar'
import PageHeader from '@/components/layout/PageHeader'
import TshirtSizes from '@/components/auction/TshirtSizes'
import TeamLogo from '@/components/TeamLogo'
import { adminStatus } from '@/lib/adminClient'
import { ageIndex, teamSummary } from '@/lib/auctionRules'
import { buildSquads } from '@/lib/squads'
import { GROUP_FIXTURES, PRACTICE_DAYS, PRACTICE_ROUNDS, TOURNAMENT_DAYS } from '@/lib/season'
import { PostAuctionData, allTeamsPdf, coloursPdf, matchesPdf, practicePdf, teamColour, teamGroup, teamPackagePdf } from '@/lib/postAuctionPdf'

const TICKS_KEY = 'jcl:post-auction-ticks:v1'
type Status = { ok: boolean; detail: string }

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x))

export default function PostAuctionPage() {
  const [auth, setAuth] = useState<boolean | null>(null)
  const [data, setData] = useState<PostAuctionData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [ticks, setTicks] = useState<Record<string, boolean>>({})
  const [showSizes, setShowSizes] = useState(false)

  useEffect(() => {
    adminStatus().then(setAuth)
    try {
      setTicks(JSON.parse(localStorage.getItem(TICKS_KEY) || '{}'))
    } catch {}
  }, [])

  const load = async () => {
    setError(null)
    try {
      const get = async (u: string) => {
        const r = await fetch(u, { cache: 'no-store' })
        if (!r.ok) throw new Error(`${u}: ${r.status}`)
        return r.json()
      }
      const [state, regs, colours, numbers, practice, matches] = await Promise.all([
        get('/api/auction/state'),
        get('/api/registrations/sorted'),
        get('/api/auction/colors'),
        get('/api/auction/team-numbers'),
        get('/api/auction/practice-schedule'),
        get('/api/auction/group-stage-schedule'),
      ])
      setData({ state, regs: regs?.data || [], colours, numbers, practice, matches })
    } catch (e: any) {
      setError(e?.message || 'Could not load')
    }
  }
  useEffect(() => {
    if (auth) load()
  }, [auth])

  const tick = (id: string) => {
    const next = { ...ticks, [id]: !ticks[id] }
    setTicks(next)
    localStorage.setItem(TICKS_KEY, JSON.stringify(next))
  }

  const run = async (key: string, fn: () => unknown) => {
    setBusy(key)
    try {
      await fn()
    } catch (e: any) {
      setError(e?.message || 'PDF failed')
    } finally {
      setBusy(null)
    }
  }

  const teams = useMemo(() => Object.keys(data?.state?.teams || {}), [data])
  const squads = useMemo(() => (data ? buildSquads(data.state, data.regs) : []), [data])

  const status = useMemo(() => {
    if (!data) return null
    const ageOf = ageIndex(data.regs)
    const full = teams.filter((t) => teamSummary(data.state, t, ageOf).slotsLeft === 0).length
    const numbered = Object.keys(data.numbers?.teamNumbers || {})
    const coloured = teams.filter((t) => teamColour(data, t)).length
    const fixtureOk = (list: any[], days: { date: string }[], expected: number) =>
      list.length === expected &&
      list.every((m) => teams.includes(m.teamA) && teams.includes(m.teamB) && days.some((d) => d.date === m.date))
    const practiceN = PRACTICE_DAYS.length * PRACTICE_ROUNDS[0].length
    const noSize = squads.flatMap((s) => s.rows).filter((r) => !r.size).length
    const s: Record<string, Status> = {
      squads: { ok: teams.length > 0 && full === teams.length, detail: `${full} of ${teams.length} squads full` },
      numbers: {
        ok: teams.length > 0 && sameSet(numbered, teams),
        detail: sameSet(numbered, teams) ? 'Numbers and groups drawn' : numbered.length ? 'Old draw (team names have changed) – draw again' : 'Not drawn yet',
      },
      colours: { ok: teams.length > 0 && coloured === teams.length, detail: `${coloured} of ${teams.length} teams have a colour` },
      practice: {
        ok: fixtureOk(data.practice?.matches || [], PRACTICE_DAYS, practiceN),
        detail: (data.practice?.matches || []).length ? (fixtureOk(data.practice.matches, PRACTICE_DAYS, practiceN) ? `${practiceN} practice slots` : 'Out of date – generate again after the team-number draw') : 'Not generated yet',
      },
      matches: {
        ok: fixtureOk(data.matches?.matches || [], TOURNAMENT_DAYS, GROUP_FIXTURES.length),
        detail: (data.matches?.matches || []).length ? (fixtureOk(data.matches.matches, TOURNAMENT_DAYS, GROUP_FIXTURES.length) ? `${GROUP_FIXTURES.length} group matches + knockouts` : 'Out of date – generate again after the team-number draw') : 'Not generated yet',
      },
      sizes: { ok: noSize === 0, detail: noSize ? `${noSize} player${noSize === 1 ? '' : 's'} without a size` : 'Every player has a size' },
    }
    return s
  }, [data, teams, squads])

  if (auth === false) {
    return (
      <>
        <Navbar />
        <main className="container-page py-14 text-center text-muted">
          Log in on the <a className="text-gold underline" href="/auction">auction page</a> first, then come back here.
        </main>
      </>
    )
  }

  type Step = { id: string; title: string; why?: string; auto?: Status; action?: React.ReactNode }
  const link = (href: string, label: string) => (
    <a href={href} target="_blank" rel="noopener" className="btn-secondary text-sm">{label}</a>
  )
  const steps: Step[] = [
    { id: 'squads', title: 'Auction finished – every squad full', auto: status?.squads, action: link('/auction', 'Auction page') },
    { id: 'signatures', title: 'Print the Teams PDF and get each owner to sign their squad', action: <button className="btn-secondary text-sm" disabled={!data || !!busy} onClick={() => run('teams', () => allTeamsPdf(data!))}>{busy === 'teams' ? 'Making…' : 'Teams PDF'}</button> },
    { id: 'numbers', title: 'Draw team numbers & groups', auto: status?.numbers, action: link('/auction/team-numbers', 'Team Numbers') },
    { id: 'colours', title: 'Colour auction – every team has a colour', auto: status?.colours, action: link('/auction/colors', 'Colour Auction') },
    { id: 'practice', title: 'Generate the practice schedule', why: `${PRACTICE_DAYS.length} nights`, auto: status?.practice, action: link('/auction/team-numbers', 'Generate') },
    { id: 'matches', title: 'Generate the tournament match schedule', why: `${TOURNAMENT_DAYS.length} days`, auto: status?.matches, action: link('/auction/team-numbers', 'Generate') },
    { id: 'tshirts', title: 'Send T-shirt sizes to each team on WhatsApp and note changes', auto: status?.sizes, action: <button className="btn-secondary text-sm" disabled={!data} onClick={() => setShowSizes(true)}>T-shirt sizes</button> },
    { id: 'tshirt-order', title: 'Final sizes to the T-shirt printer' },
    { id: 'packages', title: 'Send each owner their team package (below)' },
    { id: 'group', title: 'Share colours, practice and match schedules in the JCL group' },
    { id: 'cricheroes', title: 'CricHeroes – create the tournament and add every squad' },
    { id: 'cricheroes-owners', title: 'Owners confirm all their players are on CricHeroes' },
  ]

  return (
    <>
      <Navbar />
      <main className="container-page py-10 md:py-14">
        <PageHeader
          eyebrow="JCL 2026 · After the auction"
          title="Post-auction checklist"
          subtitle="Work down the list. Green ticks update by themselves; tick the others when they are done."
          actions={<button className="btn-secondary text-sm" onClick={load}>Refresh</button>}
        />
        {error && <div className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-red-200">{error}</div>}
        {!data && !error && <div className="text-muted">Loading…</div>}

        {data && (
          <div className="space-y-10">
            <ol className="space-y-2">
              {steps.map((s, i) => {
                const done = s.auto ? s.auto.ok : !!ticks[s.id]
                return (
                  <li key={s.id} className={`card flex flex-wrap items-center gap-3 p-3 ${done ? 'opacity-80' : ''}`}>
                    <button
                      type="button"
                      aria-label={done ? 'Done' : 'Mark done'}
                      disabled={!!s.auto}
                      onClick={() => tick(s.id)}
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-sm font-bold ${done ? 'border-green-500 bg-green-500 text-ink' : 'border-line text-muted'} ${s.auto ? 'cursor-default' : ''}`}
                    >
                      {done ? '✓' : i + 1}
                    </button>
                    <div className="min-w-[200px] flex-1">
                      <div className={`font-semibold ${done ? 'text-muted line-through' : 'text-fg'}`}>{s.title}</div>
                      {(s.auto || s.why) && (
                        <div className={`text-xs ${s.auto && !s.auto.ok ? 'text-amber-300' : 'text-muted'}`}>{[s.why, s.auto?.detail].filter(Boolean).join(' · ')}</div>
                      )}
                    </div>
                    {s.action}
                  </li>
                )
              })}
            </ol>

            <section>
              <h2 className="mb-1 font-display text-2xl tracking-display text-fg">Team packages</h2>
              <p className="mb-4 text-sm text-muted">One PDF per team: squad with phones and sizes, team number, group and colour, practice slots, matches, and the T-shirt message to confirm.</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {teams.map((t) => {
                  const c = teamColour(data, t)
                  const g = teamGroup(data, t)
                  return (
                    <button
                      key={t}
                      type="button"
                      disabled={!!busy}
                      onClick={() => run(`pkg:${t}`, () => teamPackagePdf(data, t))}
                      className="card flex items-center gap-3 p-3 text-left hover:border-gold"
                    >
                      <TeamLogo name={t} size={40} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold text-fg">{t}</div>
                        <div className="flex items-center gap-1 text-xs text-muted">
                          {c && <span className="inline-block h-3 w-3 rounded-full border border-line" style={{ background: c.hex }} />}
                          {[c?.name, g ? `Group ${g}` : null].filter(Boolean).join(' · ') || 'No colour / group yet'}
                        </div>
                      </div>
                      <span className="text-sm text-gold">{busy === `pkg:${t}` ? '…' : 'PDF'}</span>
                    </button>
                  )
                })}
              </div>
              <button
                type="button"
                className="btn-primary mt-3 text-sm"
                disabled={!!busy}
                onClick={() => run('pkg:all', async () => { for (const t of teams) await teamPackagePdf(data, t) })}
              >
                {busy === 'pkg:all' ? 'Making…' : `Download all ${teams.length} team packages`}
              </button>
            </section>

            <section>
              <h2 className="mb-1 font-display text-2xl tracking-display text-fg">By topic</h2>
              <p className="mb-4 text-sm text-muted">One PDF per topic, for the committee and the JCL group. T-shirt sizes go out as WhatsApp messages instead.</p>
              <div className="flex flex-wrap gap-2">
                <button className="btn-secondary text-sm" disabled={!!busy} onClick={() => run('teams', () => allTeamsPdf(data))}>{busy === 'teams' ? 'Making…' : 'All teams & squads'}</button>
                <button className="btn-secondary text-sm" disabled={!!busy} onClick={() => run('colours', () => coloursPdf(data))}>Team colours</button>
                <button className="btn-secondary text-sm" disabled={!!busy} onClick={() => run('practice', () => practicePdf(data))}>Practice schedule</button>
                <button className="btn-secondary text-sm" disabled={!!busy} onClick={() => run('matches', () => matchesPdf(data))}>Match schedule</button>
                <button className="btn-secondary text-sm" onClick={() => setShowSizes(true)}>T-shirt sizes (WhatsApp)</button>
              </div>
            </section>
          </div>
        )}
        {showSizes && data && <TshirtSizes state={data.state} regs={data.regs} onClose={() => setShowSizes(false)} />}
      </main>
    </>
  )
}
