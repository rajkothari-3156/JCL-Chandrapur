'use client'

import React, { useEffect, useState } from 'react'
import Papa from 'papaparse'
import jsPDF from 'jspdf'
import 'jspdf-autotable'

type AuctionState = {
  teams: Record<string, { budget: number; players: Array<{ fullName: string; points: number; time: string }> }>
  sold: Record<string, { team: string; points: number; time: string }>
  summary: Record<string, { budget: number; spent: number; remaining: number; count: number }>
  owners?: Record<string, { name: string; playing: boolean }>
  retentions?: Record<string, Array<{ fullName: string; time: string }>>
  unsold?: Array<{ fullName: string; time: string; rounds?: number; unassigned?: boolean }>
}

type Registration = {
  fullName: string
  age: string | number | null
  contact: string | null
  playingStyle: string | null
  tshirtSize: string | null
  photoUrl: string | null
}

export default function AuctionTeamsPage() {
  const [state, setState] = useState<AuctionState | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState<string | null>(null)
  const [regs, setRegs] = useState<Registration[]>([])
  const handlePrint = () => { if (typeof window !== 'undefined') window.print() }

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [rRes, sRes] = await Promise.all([
        fetch('/api/registrations', { cache: 'no-store' }),
        fetch('/api/auction/state', { cache: 'no-store' }),
      ])
      const rJson = await rRes.json()
      if (!rRes.ok) throw new Error(rJson?.error || 'Failed to load registrations')
      setRegs(rJson.data || [])
      const sJson = await sRes.json()
      if (!sRes.ok) throw new Error(sJson?.error || 'Failed to load state')
      setState(sJson)
    } catch (e: any) {
      setError(e?.message ?? 'Unknown error')
    } finally {
      setLoading(false)
    }
  }

  // Fix refresh issue: reload when component mounts or becomes visible
  useEffect(() => { 
    load()
    // Also reload when window regains focus (fixes tab switching issue)
    const handleFocus = () => load()
    window.addEventListener('focus', handleFocus)
    return () => window.removeEventListener('focus', handleFocus)
  }, [])

  const updatePoints = async (team: string, fullName: string, points: number) => {
    setSaving(`${team}:${fullName}`)
    try {
      const res = await fetch('/api/auction/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'updatePoints', team, fullName, points }) })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'Failed to update points')
      setState(json.state)
    } catch (e: any) {
      setError(e?.message ?? 'Failed to update')
    } finally {
      setSaving(null)
    }
  }

  const removePlayer = async (fullName: string) => {
    setSaving(`del:${fullName}`)
    try {
      const res = await fetch('/api/auction/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'unsell', fullName }) })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'Failed to delete player')
      setState(json.state)
    } catch (e: any) {
      setError(e?.message ?? 'Failed to delete')
    } finally {
      setSaving(null)
    }
  }

  const clearUnsold = async () => {
    setSaving('clearUnsold')
    try {
      const res = await fetch('/api/auction/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'clearUnsold' }) })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'Failed to clear unsold')
      setState(json.state)
    } catch (e: any) {
      setError(e?.message ?? 'Failed to clear unsold')
    } finally {
      setSaving(null)
    }
  }

  const exportCSV = () => {
    if (!state || !regs) return
    
    const norm = (s: string) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()
    const regIndex = new Map(regs.map(r => [norm(r.fullName), r]))
    
    // Collect all players (retained + auctioned)
    const rows: any[] = []
    
    Object.entries(state.teams || {}).forEach(([teamName, teamData]) => {
      // Add retained players
      const retentions = state.retentions?.[teamName] || []
      retentions.forEach((retention: { fullName: string; time: string }) => {
        const reg = regIndex.get(norm(retention.fullName))
        const age = typeof reg?.age === 'number' ? reg.age : parseInt(String(reg?.age ?? ''), 10)
        const baseFee = Number.isFinite(age) && age >= 35 ? 1000 : 2500
        
        rows.push({
          'Team': teamName,
          'Owner': state.owners?.[teamName]?.name || '',
          'Owner Type': state.owners?.[teamName]?.playing ? 'Playing' : 'Non-playing',
          'Player Name': retention.fullName,
          'Type': 'Base Player (Retained)',
          'Points': baseFee,
          'Age': reg?.age ?? '',
          'Contact': reg?.contact ?? '',
          'Playing Style': reg?.playingStyle ?? '',
          'T-shirt Size': reg?.tshirtSize ?? '',
          'Photo URL': reg?.photoUrl ?? '',
          'Retention Time': retention.time || ''
        })
      })
      
      // Add auctioned players
      const players = teamData.players || []
      players.forEach((player: { fullName: string; points: number; time: string }) => {
        const reg = regIndex.get(norm(player.fullName))
        
        rows.push({
          'Team': teamName,
          'Owner': state.owners?.[teamName]?.name || '',
          'Owner Type': state.owners?.[teamName]?.playing ? 'Playing' : 'Non-playing',
          'Player Name': player.fullName,
          'Type': 'Auctioned',
          'Points': player.points,
          'Age': reg?.age ?? '',
          'Contact': reg?.contact ?? '',
          'Playing Style': reg?.playingStyle ?? '',
          'T-shirt Size': reg?.tshirtSize ?? '',
          'Photo URL': reg?.photoUrl ?? '',
          'Auction Time': player.time || ''
        })
      })
    })
    
    // Sort by team, then by type (base first), then by points descending
    rows.sort((a, b) => {
      if (a.Team !== b.Team) return a.Team.localeCompare(b.Team)
      if (a.Type !== b.Type) return a.Type === 'Base Player (Retained)' ? -1 : 1
      return (b.Points || 0) - (a.Points || 0)
    })
    
    const csv = Papa.unparse(rows)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    link.setAttribute('href', url)
    link.setAttribute('download', `jcl-auction-results-${new Date().toISOString().split('T')[0]}.csv`)
    link.style.visibility = 'hidden'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const downloadPlayerTeamPDF = () => {
    if (!state || !regs) return
    
    const doc = new jsPDF()
    const norm = (s: string) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()
    const regIndex = new Map(regs.map(r => [norm(r.fullName), r]))
    
    doc.setFontSize(16)
    doc.text('JCL 2026 Auction - Final Player & Team List', 14, 20)
    doc.setFontSize(10)
    doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 28)
    
    const tableData: any[] = []
    
    Object.entries(state.teams || {}).forEach(([teamName, teamData]) => {
      // Add retained players
      const retentions = state.retentions?.[teamName] || []
      retentions.forEach((retention: { fullName: string; time: string }) => {
        const reg = regIndex.get(norm(retention.fullName))
        const age = typeof reg?.age === 'number' ? reg.age : parseInt(String(reg?.age ?? ''), 10)
        const baseFee = Number.isFinite(age) && age >= 35 ? 1000 : 2500
        
        tableData.push([
          teamName,
          retention.fullName,
          'Base',
          baseFee,
          reg?.contact ?? '',
          reg?.tshirtSize ?? ''
        ])
      })
      
      // Add auctioned players
      const players = teamData.players || []
      players.forEach((player: { fullName: string; points: number; time: string }) => {
        const reg = regIndex.get(norm(player.fullName))
        
        tableData.push([
          teamName,
          player.fullName,
          'Auctioned',
          player.points,
          reg?.contact ?? '',
          reg?.tshirtSize ?? ''
        ])
      })
    })
    
    ;(doc as any).autoTable({
      startY: 35,
      head: [['Team', 'Player Name', 'Type', 'Points', 'Phone', 'T-shirt Size']],
      body: tableData,
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [34, 139, 34], textColor: 255 },
      alternateRowStyles: { fillColor: [245, 245, 245] },
      columnStyles: {
        0: { cellWidth: 35 },
        1: { cellWidth: 45 },
        2: { cellWidth: 25 },
        3: { cellWidth: 20 },
        4: { cellWidth: 30 },
        5: { cellWidth: 25 }
      }
    })
    
    doc.save(`jcl-player-team-list-${new Date().toISOString().split('T')[0]}.pdf`)
  }

  return (
    <main className="min-h-screen p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between print:mb-2">
          <h1 className="page-title">Auction Teams</h1>
          <div className="flex items-center gap-3 print:hidden">
            <button onClick={exportCSV} className="btn-primary text-sm">Export CSV</button>
            <button onClick={downloadPlayerTeamPDF} className="btn-brand text-sm">Download Player List PDF</button>
            <button onClick={handlePrint} className="px-3 py-1.5 rounded-md border border-line text-fg text-sm">Print View</button>
            <a className="text-cricket-gold hover:underline" href="/auction">Back to Auction</a>
          </div>
        </div>

        {loading && <div className="text-fg">Loading...</div>}
        {error && <div className="text-red-200">{error}</div>}

        {!loading && !error && (
          <>
          <div className="card p-5">
            <div className="font-display text-2xl tracking-display text-fg mb-3">Team Budgets</div>
            <div className="grid md:grid-cols-4 gap-3">
              {Object.entries(state?.summary || {}).map(([name, s]) => {
                const regIndex = new Map(regs.map(r => [String(r.fullName || '').toLowerCase().replace(/\s+/g,' ').trim(), r]))
                const baseFee = (state?.retentions?.[name] || []).reduce((acc, r) => {
                  const rr = regIndex.get(String(r.fullName || '').toLowerCase().replace(/\s+/g,' ').trim())
                  const n = typeof rr?.age === 'number' ? rr.age : parseInt(String(rr?.age ?? ''), 10)
                  if (Number.isFinite(n) && (n as number) >= 35) return acc + 1000
                  return acc + 2500
                }, 0)
                const spent = s.spent + baseFee
                const remaining = s.budget - spent
                const totalPlayers = s.count + (state?.retentions?.[name] || []).length
                return (
                  <div key={name} className="rounded-lg border border-line p-3 bg-surface-2">
                    <div className="text-fg font-medium">{name}</div>
                    <div className="text-muted text-sm">Budget: {s.budget}</div>
                    <div className="text-muted text-sm">Spent: {spent}</div>
                    <div className="text-muted text-sm">Remaining: {remaining}</div>
                    <div className="text-muted text-sm">Players: {totalPlayers} ({(state?.retentions?.[name] || []).length} base + {s.count} auctioned)</div>
                  </div>
                )
              })}
            </div>
            <div className="mt-3 flex items-center gap-3">
              <div className="text-muted text-sm">Unsold Queue: {(state?.unsold || []).filter(u=>!u.unassigned).length}</div>
              <button onClick={clearUnsold} disabled={saving==='clearUnsold'} className="px-3 py-1.5 rounded-md border border-line text-fg text-sm disabled:opacity-50">Clear Unsold</button>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {Object.entries(state?.summary || {}).map(([name, s]) => (
              <div key={name} className="rounded-lg border border-line bg-surface-2">
                <div className="p-4 border-b border-line flex items-center justify-between">
                  <div>
                    <div className="text-fg font-semibold text-lg">{name}</div>
                    {(() => {
                      const regIndex = new Map(regs.map(r => [String(r.fullName || '').toLowerCase().replace(/\s+/g,' ').trim(), r]))
                      const baseFee = (state?.retentions?.[name] || []).reduce((acc, r) => {
                        const rr = regIndex.get(String(r.fullName || '').toLowerCase().replace(/\s+/g,' ').trim())
                        const n = typeof rr?.age === 'number' ? rr.age : parseInt(String(rr?.age ?? ''), 10)
                        if (Number.isFinite(n) && (n as number) >= 35) return acc + 1000
                        return acc + 2500
                      }, 0)
                      const spent = s.spent + baseFee
                      const remaining = s.budget - spent
                      return (
                        <div className="text-muted text-sm">Budget: {s.budget} • Spent: {spent} • Remaining: {remaining} • Players: {s.count}</div>
                      )
                    })()}
                    <div className="text-muted text-xs mt-1">Owner: {state?.owners?.[name]?.name || '—'} {state?.owners?.[name] ? (state?.owners?.[name]?.playing ? '(Playing)' : '(Non-playing)') : ''}</div>
                  </div>
                  <button onClick={load} className="btn-primary text-sm">Refresh</button>
                </div>
                <div className="p-4">
                  {(state?.retentions?.[name] || []).length > 0 && (
                    <div className="mb-3">
                      <div className="text-fg font-medium mb-2">Base Players (Retained)</div>
                      <div className="grid gap-2">
                        {(state?.retentions?.[name] || []).map((r, i) => {
                          const regIndex = new Map(regs.map(rr => [String(rr.fullName || '').toLowerCase().replace(/\s+/g,' ').trim(), rr]))
                          const reg = regIndex.get(String(r.fullName || '').toLowerCase().replace(/\s+/g,' ').trim())
                          const age = typeof reg?.age === 'number' ? reg.age : parseInt(String(reg?.age ?? ''), 10)
                          const baseFee = Number.isFinite(age) && (age as number) >= 35 ? 1000 : 2500
                          return (
                            <div key={i} className="grid grid-cols-[1fr_auto] items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2">
                              <div className="text-fg truncate" title={r.fullName}>{r.fullName}</div>
                              <div className="text-muted text-sm font-medium">{baseFee} pts (base)</div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                  {(state?.teams[name]?.players || []).length === 0 && (state?.retentions?.[name] || []).length === 0 && (
                    <div className="text-muted text-sm">No players yet.</div>
                  )}
                  {(state?.teams[name]?.players || []).length > 0 && (
                    <div className="mb-3">
                      <div className="text-fg font-medium mb-2">Auctioned Players</div>
                      <div className="grid gap-2">
                        {(state?.teams[name]?.players || []).map((p, i) => (
                          <div key={i} className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2">
                            <div className="text-fg truncate" title={p.fullName}>{p.fullName}</div>
                            <input
                              type="number"
                              defaultValue={p.points}
                              className="w-24 rounded-md border border-line bg-surface-2 text-fg px-2 py-1 text-sm"
                              onBlur={(e)=>{
                                const val = parseInt(e.currentTarget.value||'0',10);
                                if (!isNaN(val) && val !== p.points) updatePoints(name, p.fullName, val)
                              }}
                            />
                            <button disabled={saving===`${name}:${p.fullName}`}
                              onClick={()=>updatePoints(name, p.fullName, parseInt((document.activeElement as HTMLInputElement)?.value || String(p.points), 10) || p.points)}
                              className="rounded-md bg-gold px-3 py-1 text-sm font-semibold text-ink hover:bg-gold-strong disabled:opacity-50">Save</button>
                            <button disabled={saving===`del:${p.fullName}`}
                              onClick={()=>removePlayer(p.fullName)}
                              className="px-2 py-1 rounded-md border border-red-700 text-red-300 text-sm disabled:opacity-50">Delete</button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
          </>
        )}
        {/* Print styles */}
        <style jsx global>{`
          @media print {
            body { background: #ffffff !important; }
            main { padding: 0 !important; }
            a[href]:after { content: '' !important; }
            .print\:hidden { display: none !important; }
            .print\:mb-2 { margin-bottom: 0.5rem !important; }
            table, div, section, article { break-inside: avoid; }
          }
        `}</style>
      </div>
    </main>
  )
}
