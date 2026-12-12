'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import Papa from 'papaparse'
import Navbar from '@/components/layout/Navbar'
import PageHeader from '@/components/layout/PageHeader'
import SendSoldCards from '@/components/auction/SendSoldCards'
import TshirtSizes from '@/components/auction/TshirtSizes'
import { adminLogin, adminStatus } from '@/lib/adminClient'
import TeamSetup from '@/components/auction/TeamSetup'
import { AuctionSettings, Retention, SLOT_LABEL, TeamSummary, slotOf, ageIndex } from '@/lib/auctionRules'
import { teamLogo } from '@/lib/teams'
import { availabilityOf, type Availability } from '@/lib/availability'
import { AvailabilityNote } from '@/components/auction/AvailabilityNote'

type Registration = {
  fullName: string
  age: string | number | null
  contact: string | null
  playingStyle: string | null
  tshirtSize: string | null
  photoUrl: string | null
  serialNumber?: number
}

type AuctionState = {
  teams: Record<string, { budget: number; players: Array<{ fullName: string; points: number; time: string }> }>
  sold: Record<string, { team: string; points: number; time: string }>
  summary: Record<string, TeamSummary>
  owners?: Record<string, { name: string; playing: boolean }>
  retentions?: Record<string, Retention[]>
  settings?: AuctionSettings
  currentPick?: { fullName: string; time: string } | null
  unsold?: Array<{ fullName: string; time: string; rounds?: number; unassigned?: boolean }>
  startedAt?: string | null
  withdrawn?: Array<{ fullName: string; reason?: string; time: string }>
  currentSet?: { no: number; players: string[]; done: string[]; drawnAt: string } | null
  setCount?: number
  predictionsClosed?: boolean
  finishedAt?: string | null
  availability?: Availability
}

const SET_SIZE = 10

function norm(s: string) {
  return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()
}

// Google Drive helpers (same logic as registrations page)
const extractDriveId = (url: string): string | null => {
  if (!url) return null
  try {
    const m1 = url.match(/drive\.google\.com\/file\/d\/([^/]+)/)
    if (m1 && m1[1]) return m1[1]
    const u = new URL(url)
    const id = u.searchParams.get('id')
    if (id) return id
    const m2 = url.match(/[?&]id=([^&]+)/)
    if (m2 && m2[1]) return m2[1]
    return null
  } catch {
    return null
  }
}

const driveThumbUrl = (url: string): string => {
  const id = extractDriveId(url)
  return id ? `https://drive.google.com/thumbnail?id=${id}&sz=w200` : url
}

const driveViewUrl = (url: string): string => {
  const id = extractDriveId(url)
  return id ? `https://drive.google.com/uc?export=view&id=${id}` : url
}

export default function AuctionPage() {
  const [auth, setAuth] = useState<boolean>(false)
  const [user, setUser] = useState('')
  const [pass, setPass] = useState('')

  const [regs, setRegs] = useState<Registration[]>([])
  const [showSizes, setShowSizes] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [state, setState] = useState<AuctionState | null>(null)

  const [picked, setPicked] = useState<Registration | null>(null)
  const [pickedAnimating, setPickedAnimating] = useState(false)
  const [sellTeam, setSellTeam] = useState('')
  const [sellPoints, setSellPoints] = useState<number | ''>('')
  const [actionMsg, setActionMsg] = useState<string | null>(null)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [useUnsoldPool, setUseUnsoldPool] = useState(false)
  const [activeTab, setActiveTab] = useState<'setup'|'auction'|'budgets'>('auction')
  const [imgLoaded, setImgLoaded] = useState(false)
  const [photoOpen, setPhotoOpen] = useState(false)
  const [photoSrc, setPhotoSrc] = useState<string>('')
  const [photoAlt, setPhotoAlt] = useState<string>('')
  const [zoom, setZoom] = useState<number>(1)
  const [tx, setTx] = useState<number>(0)
  const [ty, setTy] = useState<number>(0)
  const [panning, setPanning] = useState<boolean>(false)
  const [last, setLast] = useState<{ x: number; y: number } | null>(null)
  const [editingPoints, setEditingPoints] = useState<Record<string, number>>({})

  const notify = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ type, message })
    window.clearTimeout((notify as any)._t)
    ;(notify as any)._t = window.setTimeout(() => setToast(null), type === 'error' ? 5000 : 2500)
  }

  // Every write goes through here: updates state on success, sends you back to login if the session expired.
  const api = async (action: string, body: Record<string, unknown> = {}): Promise<{ error?: string; status?: number; [k: string]: any }> => {
    try {
      const res = await fetch('/api/auction/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...body }) })
      const json = await res.json().catch(() => ({}))
      if (res.status === 401) {
        setAuth(false)
        return { error: 'Your admin session expired — please log in again', status: 401 }
      }
      if (!res.ok) {
        // re-sync with the server so the screen never shows teams/players the server doesn't have
        fetch('/api/auction/state', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((s) => s?.teams && setState(s)).catch(() => {})
        return { error: json?.error || 'Something went wrong', status: res.status }
      }
      if (json.state) setState(json.state)
      return json
    } catch {
      return { error: 'Network error — check the internet connection', status: 0 }
    }
  }
  const failed = (r: { error?: string }) => {
    if (!r.error) return false
    setActionMsg(r.error)
    notify(r.error, 'error')
    return true
  }

  // aux data for showing previous seasons stats
  const [mapping, setMapping] = useState<any | null>(null)
  const [stats2025, setStats2025] = useState<Record<string, any[]>>({})
  const [stats2024, setStats2024] = useState<Record<string, any[]>>({})
  const [stats2023, setStats2023] = useState<Record<string, any[]>>({})

  useEffect(() => {
    localStorage.removeItem('auction_admin') // old browser-only login flag
    adminStatus().then(setAuth)
  }, [])

  const loadAll = async () => {
    setLoading(true)
    setError(null)
    try {
      const [rRes, sRes] = await Promise.all([
        fetch('/api/registrations/sorted', { cache: 'no-store' }),
        fetch('/api/auction/state', { cache: 'no-store' }),
      ])
      const rJson = await rRes.json()
      if (!rRes.ok) throw new Error(rJson?.error || 'Failed to load registrations')
      setRegs(rJson.data || [])
      const sJson = await sRes.json()
      if (!sRes.ok) throw new Error(sJson?.error || 'Failed to load auction state')
      setState(sJson)
    } catch (e: any) {
      setError(e?.message ?? 'Unknown error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab')
    if (t === 'setup' || t === 'auction' || t === 'budgets') setActiveTab(t)
  }, [])

  useEffect(() => {
    if (auth) loadAll()
  }, [auth]) // eslint-disable-line react-hooks/exhaustive-deps

  // After a page refresh mid-auction, bring back the player that's currently up (the overlay still shows them).
  useEffect(() => {
    const cp = state?.currentPick
    if (!cp || picked || pickedAnimating || !regs.length) return
    const reg = regs.find((r) => norm(r.fullName) === norm(cp.fullName))
    if (reg && !state?.sold?.[norm(cp.fullName)]) setPicked(reg)
  }, [state?.currentPick, regs]) // eslint-disable-line react-hooks/exhaustive-deps

  // Lazy-load mapping and CSVs when a player is picked the first time
  const ensureAuxData = async () => {
    try {
      if (!mapping) {
        const res = await fetch('/data/name_mapping.json', { cache: 'no-store' })
        setMapping(res.ok ? await res.json() : {})
      }
    } catch { setMapping({}) }
    const loadCsv = async (path: string) => {
      const text = await (await fetch(path, { cache: 'no-store' })).text()
      const parsed = Papa.parse(text, { header: true, skipEmptyLines: true })
      return (parsed.data as any[])
    }
    const categories = ['batting','bowling','fielding'] as const
    for (const cat of categories) {
      if (!stats2025[cat]) {
        try { const rows = await loadCsv(`/data/1755406_${cat}_leaderboard.csv`); setStats2025(prev => ({ ...prev, [cat]: rows })) } catch { setStats2025(prev => ({ ...prev, [cat]: [] })) }
      }
      if (!stats2024[cat]) {
        try { const rows = await loadCsv(`/data/1243558_${cat}_leaderboard.csv`); setStats2024(prev => ({ ...prev, [cat]: rows })) } catch { setStats2024(prev => ({ ...prev, [cat]: [] })) }
      }
      if (!stats2023[cat]) {
        try { const rows = await loadCsv(`/data/840910_${cat}_leaderboard.csv`); setStats2023(prev => ({ ...prev, [cat]: rows })) } catch { setStats2023(prev => ({ ...prev, [cat]: [] })) }
      }
    }
  }

  useEffect(() => { if (picked) { void ensureAuxData() } }, [picked])

  const matchedStats = useMemo(() => {
    if (!picked) return { batting: { y2025: [], y2024: [], y2023: [] }, bowling: { y2025: [], y2024: [], y2023: [] }, fielding: { y2025: [], y2024: [], y2023: [] } }
    const selectedName = picked.fullName
    const map = mapping || {}
    const m2423 = map.jcl_2024_to_2023 || {}
    const m2324 = map.jcl_2023_to_2024 || {}
    const regTo24 = map.reg_to_2024 || {}
    const regTo23 = map.reg_to_2023 || {}
    const normSel = norm(selectedName)

    const keys2024 = Object.keys(m2423)
    const key2024 = keys2024.find(k => norm(k) === normSel)
    const mapped23From24: string[] = key2024 ? (m2423[key2024] || []) : []

    const keys2023 = Object.keys(m2324)
    const key2023 = keys2023.find(k => norm(k) === normSel)
    const mapped24From23: string[] = key2023 ? (m2324[key2023] || []) : []

    const reg24Keys = Object.keys(regTo24)
    const reg23Keys = Object.keys(regTo23)
    const regKey24 = reg24Keys.find(k => norm(k) === normSel)
    const regKey23 = reg23Keys.find(k => norm(k) === normSel)
    const regMapped24: string[] = regKey24 ? (regTo24[regKey24] || []) : []
    const regMapped23: string[] = regKey23 ? (regTo23[regKey23] || []) : []

    const regTo25 = map.reg_to_2025 || {}
    const regKey25 = Object.keys(regTo25).find(k => norm(k) === normSel)
    const names25 = [selectedName, ...(regKey25 ? regTo25[regKey25] : [])].map(norm)
    const names24 = [selectedName, ...mapped24From23, ...regMapped24].map(norm)
    const names23 = [selectedName, ...mapped23From24, ...regMapped23].map(norm)

    const pickRows = (rows: any[] | undefined, names: string[]) => {
      if (!rows) return []
      return rows.filter(r => names.includes(norm(r.name || r.Name || '')))
    }
    return {
      batting: { y2025: pickRows(stats2025['batting'], names25), y2024: pickRows(stats2024['batting'], names24), y2023: pickRows(stats2023['batting'], names23) },
      bowling: { y2025: pickRows(stats2025['bowling'], names25), y2024: pickRows(stats2024['bowling'], names24), y2023: pickRows(stats2023['bowling'], names23) },
      fielding: { y2025: pickRows(stats2025['fielding'], names25), y2024: pickRows(stats2024['fielding'], names24), y2023: pickRows(stats2023['fielding'], names23) },
    }
  }, [picked, mapping, stats2025, stats2024, stats2023])

  const ageOf = useMemo(() => ageIndex(regs), [regs])

  const unsold = useMemo(() => {
    const soldMap = state?.sold || {}
    const retSet = new Set(
      Object.values(state?.retentions || {})
        .flat()
        .map(r => norm(r.fullName))
    )
    const withdrawnSet = new Set((state?.withdrawn || []).map(w => norm(w.fullName)))
    const unassignedSet = new Set(
      (state?.unsold || [])
        .filter(u => u.unassigned)
        .map(u => norm(u.fullName))
    )
    const queuedUnsoldSet = new Set(
      (state?.unsold || [])
        .filter(u => !u.unassigned)
        .map(u => norm(u.fullName))
    )
    return regs.filter(r => {
      const key = norm(r.fullName)
      // Default pool excludes: sold, retained, unassigned, and currently in unsold queue (i.e., will be retried in next round)
      return !soldMap[key] && !retSet.has(key) && !unassignedSet.has(key) && !queuedUnsoldSet.has(key) && !withdrawnSet.has(key)
    })
  }, [regs, state])

  const unsoldQueue = useMemo(() => (state?.unsold || [])
    .filter(u => !u.unassigned)
    .map(u => u.fullName), [state])

  // The set being auctioned: drawn at random (10 at a time), shown on the big screens and on /play.
  const setInfo = useMemo(() => {
    const set = state?.currentSet
    if (!set) return null
    const done = new Set(set.done.map(norm))
    const up = norm(state?.currentPick?.fullName || '')
    const players = set.players.map((name) => {
      const key = norm(name)
      const sale = state?.sold?.[key]
      const status: 'sold' | 'up' | 'unsold' | 'open' = sale ? 'sold' : key === up ? 'up' : done.has(key) ? 'unsold' : 'open'
      const reg = regs.find((r) => norm(r.fullName) === key) || null
      return { name, key, status, sale, reg }
    })
    return { no: set.no, players, open: players.filter((p) => p.status === 'open'), done }
  }, [state, regs])

  const drawSet = async () => {
    if (picked || pickedAnimating) { notify('Finish the player on the block first (sell, unsold or put back)', 'error'); return }
    const unsoldQueueNorm = new Set(unsoldQueue.map(norm))
    const fromQueue = () => regs.filter(r => unsoldQueueNorm.has(norm(r.fullName)) && !setInfo?.done.has(norm(r.fullName)))
    let source = useUnsoldPool ? fromQueue() : unsold
    if (!source.length && !useUnsoldPool && fromQueue().length) {
      setUseUnsoldPool(true)
      source = fromQueue()
      notify('First round complete — drawing from the Unsold Queue', 'success')
    }
    if (!source.length) { notify('No players left to draw', 'error'); return }
    let force = false
    if (setInfo?.open.length) {
      if (!confirm(`Set ${setInfo.no} still has ${setInfo.open.length} player(s) to go. Draw a new set anyway? They go back into the pool.`)) return
      force = true
    }
    const pool = [...source]
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]] }
    const players = pool.slice(0, SET_SIZE).map(r => r.fullName)
    const r = await api('drawSet', { players, force })
    if (!failed(r)) notify(`Set ${r.state?.currentSet?.no ?? ''} drawn — ${players.length} players. Fans can call them on /play.`, 'success')
  }

  const cancelSet = async () => {
    if (!setInfo) return
    if (!confirm(`Cancel set ${setInfo.no}? The ${setInfo.open.length} player(s) still to go return to the pool.`)) return
    const r = await api('clearSet')
    if (!failed(r)) notify('Set cancelled', 'success')
  }

  const putUp = async (p: { name: string; reg: Registration | null }) => {
    if (picked || pickedAnimating) { notify('Finish the player on the block first', 'error'); return }
    setPicked(p.reg || { fullName: p.name, age: null, contact: null, playingStyle: null, tshirtSize: null, photoUrl: null })
    setSellTeam('')
    setSellPoints('')
    const r = await api('setCurrentPick', { fullName: p.name })
    if (failed(r)) setPicked(null)
  }

  const startRandomPick = async () => {
    if (pickedAnimating) { setActionMsg('Random pick already in progress'); return }
    if (picked) { setActionMsg('Finish action on current player (sell or mark unsold) before picking next'); return }
    const pool = (setInfo?.open || []).map((p) => p.reg).filter((r): r is Registration => !!r)
    if (!pool.length) {
      const m = setInfo ? `Set ${setInfo.no} is done — draw the next set` : 'Draw a set first'
      setActionMsg(m)
      notify(m, 'error')
      return
    }
    setPickedAnimating(true)
    setPicked(null)
    setImgLoaded(false)
    setSellTeam('')
    setSellPoints('')
    const duration = 2500
    const tick = 80
    const start = Date.now()
    let finalPick: Registration | null = null
    const timer = setInterval(() => {
      const idx = Math.floor(Math.random() * pool.length)
      const player = pool[idx]
      setPicked(player)
      finalPick = player
      if (Date.now() - start > duration) {
        clearInterval(timer)
        setPickedAnimating(false)
        // Send the final pick to the API so OBS page can display it
        if (finalPick) {
          const name = finalPick.fullName
          api('setCurrentPick', { fullName: name }).then((r) => {
            if (failed(r)) setPicked(null)
          })
        }
      }
    }, tick)
  }

  useEffect(() => { setImgLoaded(false) }, [picked])
  useEffect(() => {
    if (picked?.photoUrl) {
      setPhotoSrc(driveViewUrl(picked.photoUrl))
      setPhotoAlt(picked.fullName)
      setZoom(1); setTx(0); setTy(0); setPanning(false); setLast(null)
    }
  }, [picked?.photoUrl])

  const handleLogin = async () => {
    const r = await adminLogin(user, pass)
    if (r.ok) {
      setPass('')
      setAuth(true)
    } else {
      setActionMsg(r.error || 'Invalid credentials')
    }
  }

  const saveSetup = async (teams: unknown[], settings: AuctionSettings) => {
    const r = await api('setupTeams', { teams, settings })
    if (failed(r)) return false
    notify('Teams saved', 'success')
    return true
  }

  const sellPicked = async () => {
    if (!picked) return
    if (!sellTeam || sellPoints === '' || Number(sellPoints) < 0) { const m = 'Pick team and points'; setActionMsg(m); notify(m, 'error'); return }
    const payload = { fullName: picked.fullName, team: sellTeam, points: Number(sellPoints) }
    let r = await api('sell', payload)
    // budget/squad rule broken: let the auctioneer override deliberately
    if (r.status === 422 && confirm(`${r.error}\n\nSave this sale anyway?`)) r = await api('sell', { ...payload, force: true })
    if (failed(r)) return
    setActionMsg(`${picked.fullName} sold to ${sellTeam} for ${payload.points}`)
    notify('Sold saved', 'success')
    setPicked(null)
    setSellTeam('')
    setSellPoints('')
  }

  const markUnsold = async () => {
    if (!picked) return
    const r = await api('unsold', { fullName: picked.fullName })
    if (failed(r)) return
    setActionMsg(`${picked.fullName} marked unsold`)
    notify('Marked unsold', 'success')
    setPicked(null)
  }


  const clearUnsold = async () => {
    if (!confirm('Clear the whole unsold queue? Those players go back into the first-round pool.')) return
    const r = await api('clearUnsold')
    if (failed(r)) return
    notify('Cleared unsold queue', 'success')
  }


  const restoreUnassigned = async () => {
    const r = await api('restoreUnassigned')
    if (failed(r)) return
    notify('Unassigned players restored to unsold queue', 'success')
  }


  // ...

  const updatePoints = async (team: string, fullName: string, points: number) => {
    const r = await api('updatePoints', { team, fullName, points })
    if (failed(r)) return
    notify('Points updated', 'success')
  }


  const removePlayer = async (fullName: string) => {
    if (!confirm(`Remove ${fullName} from their team? They go back into the auction pool.`)) return
    const r = await api('unsell', { fullName })
    if (failed(r)) return
    notify('Player removed', 'success')
  }


  const markUnassigned = async () => {
    if (!picked) return
    const r = await api('markUnassigned', { fullName: picked.fullName })
    if (failed(r)) return
    setActionMsg(`${picked.fullName} marked unassigned`)
    notify('Marked unassigned', 'success')
    setPicked(null)
  }


  const downloadTeamsPdf = () => {
                  const printWindow = window.open('', '_blank')
                  if (!printWindow) { notify('Please allow popups to download PDF', 'error'); return }
                  
                  const regIndex = new Map(regs.map(r => [norm(r.fullName), r]))
                  const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as Record<string, string>)[c])
                  let html = `
                    <!DOCTYPE html>
                    <html>
                    <head>
                      <title>JCL 2026 Teams & Players</title>
                      <style>
                        body { font-family: Arial, sans-serif; padding: 20px; }
                        h1 { text-align: center; color: #2d5016; margin-bottom: 30px; }
                        .team { page-break-inside: avoid; margin-bottom: 30px; }
                        .team-header { background: #4a7c2f; color: white; padding: 10px; font-size: 18px; font-weight: bold; margin-bottom: 10px; }
                        table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
                        th { background: #6b9d47; color: white; padding: 8px; text-align: left; border: 1px solid #ddd; }
                        td { padding: 8px; border: 1px solid #ddd; }
                        tr:nth-child(even) { background: #f9f9f9; }
                        .retained { background: #e8f5e9 !important; }
                        .owner-info { font-size: 14px; color: #555; margin-bottom: 10px; padding: 5px 10px; background: #f0f0f0; }
                        @media print {
                          .team { page-break-inside: avoid; }
                        }
                      </style>
                    </head>
                    <body>
                      <h1>JCL 2026 - Teams & Players</h1>
                  `
                  
                  Object.entries(state?.teams || {}).forEach(([teamName, teamData]) => {
                    const owner = state?.owners?.[teamName]
                    const retentions = state?.retentions?.[teamName] || []
                    const players = teamData.players || []
                    
                    html += `<div class="team">`
                    html += `<div class="team-header">${esc(teamName)}</div>`
                    if (owner?.name) {
                      html += `<div class="owner-info">Owner: ${esc(owner.name)} ${owner.playing ? '(Playing)' : '(Non-playing)'}</div>`
                    }
                    html += `<table><thead><tr><th>Player Name</th><th>Contact</th><th>T-Shirt Size</th><th>Type</th></tr></thead><tbody>`
                    
                    retentions.forEach(r => {
                      const reg = regIndex.get(norm(r.fullName))
                      html += `<tr class="retained"><td>${esc(r.fullName)}</td><td>${esc(reg?.contact || '—')}</td><td>${esc(reg?.tshirtSize || '—')}</td><td>Base player</td></tr>`
                    })
                    
                    players.forEach(p => {
                      const reg = regIndex.get(norm(p.fullName))
                      html += `<tr><td>${esc(p.fullName)}</td><td>${esc(reg?.contact || '—')}</td><td>${esc(reg?.tshirtSize || '—')}</td><td>Auctioned (${p.points} pts)</td></tr>`
                    })
                    
                    html += `</tbody></table></div>`
                  })
                  
                  html += `</body></html>`
                  printWindow.document.write(html)
                  printWindow.document.close()
                  printWindow.focus()
                  setTimeout(() => printWindow.print(), 250)
                  }

  return (
    <>
      <Navbar />
      <main className="container-page py-10 md:py-14">
      <div className="space-y-6">
        <PageHeader
          eyebrow="JCL 2026 · Live"
          title="Player Auction"
          actions={
            <>
              {[
                ['/auction/intro', '▶ Intro'],
                ['/auction/obs', '📺 OBS / Broadcast'],
                ['/auction/present', '🖥 Presentation'],
                ['/auction/overlay', 'Player + fair price'],
                ['/auction/radar', 'Team radar'],
                ['/auction/crowd', 'Crowd game + QR'],
                ['/cards', 'Player cards'],
              ].map(([href, label]) => (
                <a key={href} href={href} target="_blank" rel="noopener" className="inline-flex items-center gap-2 rounded-lg border border-gold/60 bg-gold/10 px-4 py-2 font-semibold text-gold hover:bg-gold/20">
                  {label}
                </a>
              ))}
            </>
          }
        />

        {toast && (
          <div className={`fixed top-4 right-4 z-50 rounded-md px-4 py-2 shadow-lg ${toast.type === 'success' ? 'bg-brand-strong text-white' : 'bg-red-600 text-white'}`}>
            {toast.message}
          </div>
        )}

        {/* Admin login panel */}
        {!auth && (
          <div className="card max-w-md">
            <div className="font-display text-3xl tracking-display text-fg mb-4">Admin login</div>
            <div className="space-y-3">
              <div>
                <label className="block text-muted text-sm mb-1">Username</label>
                <input
                  value={user}
                  onChange={(e) => setUser(e.target.value)}
                  className="w-full input"
                  placeholder="admin"
                />
              </div>
              <div>
                <label className="block text-muted text-sm mb-1">Password</label>
                <input
                  type="password"
                  value={pass}
                  onChange={(e) => setPass(e.target.value)}
                  className="w-full input"
                  placeholder="Enter password"
                />
              </div>
              {actionMsg && <div className="text-red-200 text-sm">{actionMsg}</div>}
              <button
                type="button"
                onClick={handleLogin}
                className="btn-primary"
              >
                Login
              </button>
            </div>
          </div>
        )}

        {/* Main auction UI only visible after login */}
        {auth && (
          <>
            {loading && <div className="py-8 text-center text-muted" role="status">Loading auction…</div>}
            {error && <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-red-200" role="alert">{error}</div>}

            {!loading && !error && (
              <>
            <div className="flex flex-wrap items-center gap-2 mb-3 rounded-xl border border-line bg-surface/60 p-2">
              <button type="button" onClick={() => setActiveTab('setup')} className={`min-h-[40px] px-4 rounded-lg text-sm font-semibold border transition-colors ${activeTab==='setup' ? 'bg-gold text-ink border-gold' : 'bg-surface text-muted hover:text-fg border-line'}`}>Teams & Base Players</button>
              <button type="button" onClick={() => setActiveTab('auction')} className={`min-h-[40px] px-4 rounded-lg text-sm font-semibold border transition-colors ${activeTab==='auction' ? 'bg-gold text-ink border-gold' : 'bg-surface text-muted hover:text-fg border-line'}`}>Player Auction</button>
              <button type="button" onClick={() => setActiveTab('budgets')} className={`min-h-[40px] px-4 rounded-lg text-sm font-semibold border transition-colors ${activeTab==='budgets' ? 'bg-gold text-ink border-gold' : 'bg-surface text-muted hover:text-fg border-line'}`}>Team Budgets</button>
              <div className="ml-auto flex gap-2">
                <button type="button" onClick={downloadTeamsPdf} className="btn-secondary text-sm">Teams PDF</button>
                <button type="button" onClick={() => setShowSizes(true)} className="btn-secondary text-sm">T-shirt sizes</button>
                <a href="/auction/post" className="btn-secondary text-sm">Post-auction checklist</a>
                <button type="button" onClick={() => window.location.href = '/auction/participants'} className="btn-secondary text-sm">Participants</button>
                <button type="button" onClick={() => window.location.href = '/auction/team-numbers'} className="btn-secondary text-sm">Team Numbers</button>
                <button type="button" onClick={() => window.location.href = '/auction/colors'} className="btn-secondary text-sm">Colour Auction</button>
                <button type="button" onClick={() => window.location.href = '/auction/practice-schedule'} className="btn-secondary text-sm">Practice Schedule</button>
              </div>
            </div>
            {showSizes && <TshirtSizes state={state} regs={regs} onClose={() => setShowSizes(false)} />}
            {activeTab==='setup' && (
            <div className="space-y-4">
            <TeamSetup key={Object.keys(state?.teams || {}).join('|') || 'new'} state={state} regs={regs} save={saveSetup} />
            <div className="card p-5 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[240px]">
                <div className="font-display text-2xl tracking-display text-fg">Fan price predictions</div>
                <div className="text-sm text-muted">
                  {state?.predictionsClosed
                    ? 'Closed — fans can’t change any price or team call on /play.'
                    : 'Open — fans can call prices and teams on /play, before and during the auction. Each player’s call locks by itself when that player goes under the hammer.'}
                </div>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${state?.predictionsClosed ? 'bg-red-500/15 text-red-300' : 'bg-brand/20 text-brand-soft'}`}>
                {state?.predictionsClosed ? 'Closed' : 'Open'}
              </span>
              <button
                className="btn-secondary"
                onClick={async () => {
                  const open = Boolean(state?.predictionsClosed)
                  if (!confirm(open ? 'Reopen predictions so fans can call prices again?' : 'Close all predictions now? Fans will no longer be able to change any call.')) return
                  const r = await api('setPredictionsOpen', { open })
                  if (!failed(r)) notify(open ? 'Predictions reopened' : 'Predictions closed', 'success')
                }}
              >
                {state?.predictionsClosed ? 'Reopen' : 'Close all'}
              </button>
            </div>
            <div className="card p-5 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[240px]">
                <div className="font-display text-2xl tracking-display text-fg">Auction finished</div>
                <div className="text-sm text-muted">
                  {state?.finishedAt
                    ? `Marked finished ${new Date(state.finishedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}. Fantasy is open on /play.`
                    : 'When the last player is done, mark the auction finished — this opens the Fantasy tab on /play. The Leaderboard tab opens by itself when the first set is drawn.'}
                </div>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${state?.finishedAt ? 'bg-brand/20 text-brand-soft' : 'bg-surface-2 text-muted'}`}>
                {state?.finishedAt ? 'Finished' : state?.startedAt ? 'In progress' : 'Not started'}
              </span>
              <button
                className={state?.finishedAt ? 'btn-secondary' : 'btn-primary'}
                onClick={async () => {
                  const finished = !state?.finishedAt
                  if (!confirm(finished ? 'Mark the auction finished and open Fantasy for fans?' : 'Reopen the auction? Fantasy closes again on /play.')) return
                  const r = await api('setFinished', { finished })
                  if (!failed(r)) notify(finished ? 'Auction finished — Fantasy is open' : 'Auction reopened', 'success')
                }}
              >
                {state?.finishedAt ? 'Reopen' : 'Mark finished'}
              </button>
            </div>
            <div className="card p-5 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[240px]">
                <div className="font-display text-2xl tracking-display text-fg">Restart auction</div>
                <div className="text-sm text-muted">
                  Undoes all sales ({Object.keys(state?.sold || {}).length}), clears the unsold queue ({(state?.unsold || []).length}) and the player on the block{state?.currentPick ? ` (${state.currentPick.fullName})` : ''}, clears the current set, resets the fans' Play game (calls, results, leaderboard). Teams, budgets, owners, base players and withdrawn players stay.
                </div>
              </div>
              <button
                className="btn-danger"
                onClick={async () => {
                  if (!confirm("Restart the auction? All sales, the unsold queue and the fans' Play leaderboard will be cleared. Teams, base players and fans' pre-auction prices stay.")) return
                  const r = await api('restartAuction')
                  if (failed(r)) return
                  setPicked(null)
                  setUseUnsoldPool(false)
                  notify('Auction restarted', 'success')
                }}
              >
                Restart auction
              </button>
            </div>
            <div className="card p-5">
              <div>
                <div className="font-display text-2xl tracking-display text-fg mb-3">Danger Zone</div>
                <div className="flex items-center gap-3">
                  <div className="text-muted text-sm flex-1">Reset all auction data (teams, owners, retentions, sales). This cannot be undone.</div>
                  <button onClick={async () => {
                    const password = prompt('Enter admin password to reset all data:')
                    if (!password) return
                    if (!confirm('Are you sure you want to reset ALL auction data? This will delete all teams, owners, retentions, and sales. This action cannot be undone!')) return
                    try {
                      const res = await fetch('/api/auction/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: true, password }) })
                      const json = await res.json()
                      if (!res.ok) { notify(json?.error || 'Failed to reset', 'error'); return }
                      setPicked(null)
                      notify('Auction data reset successfully', 'success')
                      await loadAll()
                    } catch (e: any) {
                      notify(e?.message || 'Failed to reset', 'error')
                    }
                  }} className="btn-danger">Reset All Data</button>
                </div>
              </div>
            </div>
            </div>
            )}

            {activeTab==='auction' && (
            <div className="card p-5">
              <div className="flex items-center gap-3 mb-3">
                <button onClick={drawSet} disabled={pickedAnimating || !!picked} className={setInfo?.open.length ? 'btn-secondary' : 'btn-primary'}>
                  Draw next set ({SET_SIZE})
                </button>
                <button onClick={startRandomPick} disabled={pickedAnimating || !!picked || !setInfo?.open.length} className={setInfo?.open.length ? 'btn-primary' : 'btn-secondary'}>Random Pick</button>
                {picked && !pickedAnimating && (
                  <button
                    onClick={async () => {
                      if (!confirm(`Put ${picked.fullName} back in the pool without selling or marking unsold?`)) return
                      const r = await api('clearCurrentPick')
                      if (!failed(r)) { setPicked(null); notify(`${picked.fullName} put back in the pool`, 'success') }
                    }}
                    className="btn-secondary"
                  >
                    Put back
                  </button>
                )}
                <label className="inline-flex items-center gap-2 text-fg">
                  <input type="checkbox" checked={useUnsoldPool} onChange={(e)=>setUseUnsoldPool(e.target.checked)} /> Draw from Unsold Queue ({unsoldQueue.length})
                </label>
                <div className="text-muted text-sm">Left to draw: {useUnsoldPool ? unsoldQueue.length : unsold.length}</div>
                {actionMsg && <div className="text-fg text-sm">{actionMsg}</div>}
              </div>

              {setInfo ? (
                <div className="mb-3 rounded-lg border border-gold/40 bg-surface-2 p-3">
                  <div className="mb-2 flex flex-wrap items-center gap-3">
                    <div className="font-display text-2xl tracking-display text-gold">Set {setInfo.no}</div>
                    <div className="text-sm text-muted">{setInfo.open.length} of {setInfo.players.length} still to go · on the big screens and /play</div>
                    <button type="button" onClick={cancelSet} disabled={!!picked || pickedAnimating} className="ml-auto text-xs text-muted underline hover:text-fg disabled:opacity-40">Cancel set</button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {setInfo.players.map((p) => (
                      <button
                        key={p.key}
                        type="button"
                        title={p.status === 'open' ? `Put ${p.name} up now` : undefined}
                        disabled={p.status !== 'open' || !!picked || pickedAnimating}
                        onClick={() => putUp(p)}
                        className={`rounded-md border px-2.5 py-1.5 text-sm transition ${
                          p.status === 'up' ? 'border-gold bg-gold/20 font-bold text-gold'
                          : p.status === 'sold' ? 'border-brand/40 bg-brand/10 text-brand-soft'
                          : p.status === 'unsold' ? 'border-line text-muted line-through'
                          : 'border-line bg-surface hover:border-gold hover:text-gold disabled:hover:border-line disabled:hover:text-fg'
                        }`}
                      >
                        {p.reg?.serialNumber != null && <span className="mr-1 text-muted">#{p.reg.serialNumber}</span>}
                        {p.name}
                        {p.status === 'sold' && p.sale && <span className="ml-1 text-xs">· {p.sale.team} {p.sale.points}</span>}
                        {p.status === 'up' && <span className="ml-1 text-xs">· on the block</span>}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 text-xs text-muted">Random Pick chooses from this set. Or click a name to put that player up.</div>
                </div>
              ) : (
                <div className="mb-3 rounded-lg border border-dashed border-line p-3 text-sm text-muted">
                  No set drawn yet. Click <b className="text-fg">Draw next set</b> to pick {SET_SIZE} players at random — they show on the presentation and OBS screens, and fans can call all of them on /play.
                </div>
              )}

              <div className={`relative overflow-hidden rounded-lg border border-line ${pickedAnimating ? 'animate-pulse' : ''}`}>
                <div className="p-4 grid md:grid-cols-[160px_1fr] gap-4 items-center">
                  <div className="w-full h-40 bg-surface flex items-center justify-center rounded-lg border border-line">
                    {picked && !pickedAnimating && picked.photoUrl ? (
                      <button
                        type="button"
                        className="block"
                        onClick={() => {
                          setPhotoSrc(driveViewUrl(picked.photoUrl || ''))
                          setPhotoAlt(picked.fullName)
                          setZoom(1); setTx(0); setTy(0); setPanning(false); setLast(null)
                          setPhotoOpen(true)
                        }}
                        title="View photo"
                      >
                        <img src={driveThumbUrl(picked.photoUrl)} alt={picked.fullName} onLoad={() => setImgLoaded(true)} className={`max-h-40 object-contain transition-opacity duration-500 ease-out ${imgLoaded ? 'opacity-100' : 'opacity-0'}`} />
                      </button>
                    ) : (
                      <div className="text-muted text-sm">{pickedAnimating ? 'Selecting player...' : 'No Photo'}</div>
                    )}
                  </div>
                  <div className="space-y-1">
                    {(() => {
                      const age = picked?.age
                      const n = typeof age === 'number' ? age : parseInt(String(age ?? ''), 10)
                      const is35Plus = Number.isFinite(n) && (n as number) >= 35
                      return (
                        <>
                          <div className={`font-display text-5xl leading-none tracking-display ${is35Plus ? 'text-gold' : 'text-fg'}`}>{picked ? picked.fullName : '—'}</div>
                          <div className={`text-sm ${is35Plus ? 'text-muted' : 'text-muted'}`}>Serial #: {picked?.serialNumber ?? '—'}</div>
                          <div className={`text-sm ${is35Plus ? 'text-muted' : 'text-muted'}`}>Age: {picked?.age ?? ''} {Number.isFinite(n) ? `• ${(n as number) >= 35 ? '35+' : 'Below 35'}` : ''}</div>
                        </>
                      )
                    })()}
                    <div className="text-muted text-sm">Style: {picked?.playingStyle ?? ''}</div>
                    {picked && (
                      <AvailabilityEdit
                        name={picked.fullName}
                        note={availabilityOf(state?.availability, picked.fullName)}
                        onSave={async (text) => { const r = await api('setAvailability', { fullName: picked.fullName, text }); if (!failed(r)) notify(text ? 'Availability saved' : 'Availability cleared', 'success') }}
                      />
                    )}
                  </div>
                </div>
                {/* pseudo graphic bar */}
                <div className="absolute bottom-0 left-0 h-1 w-full bg-gradient-to-r from-cricket-gold/0 via-cricket-gold/60 to-cricket-gold/0"></div>
              </div>

              {/* Previous Seasons — Batting, Bowling, Fielding */}
              {(['batting','bowling','fielding'] as const).map((cat) => {
                const label = cat.charAt(0).toUpperCase() + cat.slice(1)
                const y2025 = (matchedStats as any)[cat]?.y2025 || []
                const y2024 = (matchedStats as any)[cat]?.y2024 || []
                const y2023 = (matchedStats as any)[cat]?.y2023 || []
                const hasAny = (y2025.length > 0 || y2024.length > 0 || y2023.length > 0)
                if (!hasAny) return null
                const keySets: Record<string, string[]> = {
                  batting: ['Sixes','Balls','Runs','Runs Scored','Total Runs','SR','Strike Rate'],
                  bowling: ['Wickets','Overs','Maidens','Economy','Avg','Average','Runs Given','Balls','Dot Balls','Best','5W'],
                  fielding: ['Catches','Run Outs','Stumpings','Dismissals','Innings','Matches'],
                }
                const renderCard = (yr: '2025'|'2024'|'2023', rows: any[]) => {
                  if (!rows || rows.length === 0) return (
                    <div key={yr} className="rounded-lg border border-line bg-surface-2 p-3"><div className="font-display text-xl tracking-display text-gold">{label} {yr}</div><div className="text-muted text-sm">No record</div></div>
                  )
                  const r = rows[0] as any
                  let items: Array<{ k: string; v: any }>
                  if (cat === 'batting') {
                    // Map to actual CSV headers with fallbacks
                    const pick = (...keys: string[]) => {
                      for (const k of keys) {
                        const v = r[k]
                        if (v !== undefined && v !== null && String(v) !== '') return v
                      }
                      return ''
                    }
                    const sixes = pick('6s', 'Sixes')
                    const balls = pick('ball_faced', 'Balls', 'balls')
                    const runs = pick('total_runs', 'Runs', 'Runs Scored', 'Total Runs')
                    const sr = pick('strike_rate', 'SR', 'Strike Rate')
                    items = [
                      { k: 'Total 6s', v: sixes },
                      { k: 'Total Balls', v: balls },
                      { k: 'Total Runs', v: runs },
                      { k: 'Strike Rate', v: sr },
                    ].filter(x => x.v !== undefined && x.v !== null && String(x.v) !== '')
                  } else if (cat === 'fielding') {
                    const pick = (...keys: string[]) => {
                      for (const k of keys) {
                        const v = r[k]
                        if (v !== undefined && v !== null && String(v) !== '') return v
                      }
                      return ''
                    }
                    const catches = pick('total_catches', 'catches', 'Catches')
                    const stumpings = pick('stumpings', 'Stumpings')
                    const runOutsRaw = pick('run_outs', 'Run Outs')
                    const assistRunOutsRaw = pick('assist_run_outs', 'Assist Run Outs', 'Assists')
                    const dismissals = pick('total_dismissal', 'Dismissals')
                    const toNum = (v: any) => {
                      const n = Number(String(v).replace(/[^0-9.-]/g, ''))
                      return Number.isFinite(n) ? n : 0
                    }
                    const totalRunOuts = toNum(runOutsRaw) + toNum(assistRunOutsRaw)
                    items = [
                      { k: 'Catches', v: catches },
                      { k: 'Stumpings', v: stumpings },
                      { k: 'Total Run Outs', v: totalRunOuts },
                      { k: 'Dismissals', v: dismissals },
                    ].filter(x => x.v !== undefined && x.v !== null && String(x.v) !== '')
                  } else if (cat === 'bowling') {
                    const pick = (...keys: string[]) => {
                      for (const k of keys) {
                        const v = r[k]
                        if (v !== undefined && v !== null && String(v) !== '') return v
                      }
                      return ''
                    }
                    const wickets = pick('total_wickets', 'Wickets', 'wickets')
                    const overs = pick('overs', 'Overs')
                    const maidens = pick('maidens', 'Maidens')
                    const economy = pick('economy', 'Economy', 'Econ')
                    const average = pick('avg', 'Average', 'Avg')
                    const runsGiven = pick('runs', 'Runs Given', 'Runs')
                    const balls = pick('balls', 'Balls')
                    const dots = pick('dot_balls', 'Dot Balls', 'Dots')
                    const best = pick('highest_wicket', 'Best', 'Best Bowling')
                    const fiveW = pick('5W', 'Five Wicket', 'Five-for')
                    items = [
                      { k: 'Total Wickets', v: wickets },
                      { k: 'Overs', v: overs },
                      { k: 'Maidens', v: maidens },
                      { k: 'Economy', v: economy },
                      { k: 'Average', v: average },
                      { k: 'Runs Given', v: runsGiven },
                      { k: 'Balls', v: balls },
                      { k: 'Dot Balls', v: dots },
                      { k: 'Best', v: best },
                      { k: '5W', v: fiveW },
                    ].filter(x => x.v !== undefined && x.v !== null && String(x.v) !== '')
                  } else {
                    items = keySets[cat].map(k => ({ k, v: r[k] ?? r[k.toLowerCase?.()] ?? r[String(k).toLowerCase()] })).filter(x => x.v !== undefined && x.v !== null && String(x.v) !== '')
                  }
                  return (
                    <div key={yr} className="rounded-lg border border-line bg-surface-2 p-3">
                      <div className="font-display text-xl tracking-display text-gold mb-1">{label} {yr}</div>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-fg text-sm">
                        {items.slice(0, 10).map((it, i) => (
                          <div key={i} className="flex justify-between gap-2"><span className="text-muted">{it.k}</span><span>{String(it.v)}</span></div>
                        ))}
                      </div>
                    </div>
                  )
                }
                return (
                  <div key={cat} className="mt-4">
                    <div className="grid md:grid-cols-3 gap-3">
                      {renderCard('2025', y2025)}
                      {renderCard('2024', y2024)}
                      {renderCard('2023', y2023)}
                    </div>
                  </div>
                )
              })}

              <div className="mt-4 grid md:grid-cols-[1fr_auto_auto_auto_auto] gap-3 items-end">
                <div>
                  <label className="block text-muted text-sm mb-1">Team</label>
                  <select value={sellTeam} onChange={(e)=>setSellTeam(e.target.value)} disabled={!picked || pickedAnimating} className="w-full input">
                    <option value="">Select team</option>
                    {Object.keys(state?.teams || {}).map(t => {
                      const sm = state?.summary?.[t]
                      return (
                        <option key={t} value={t}>
                          {t}{sm ? (sm.slotsLeft > 0 ? ` — max bid ${sm.maxBid} · ${sm.slotsLeft} slots left` : ' — squad full') : ''}
                        </option>
                      )
                    })}
                  </select>
                </div>
                <div>
                  <label className="block text-muted text-sm mb-1">Points</label>
                  <input type="number" min={0} step={100} value={sellPoints} disabled={!picked || pickedAnimating} onChange={(e)=>{ const v = parseInt(e.target.value,10); setSellPoints(e.target.value === '' || !Number.isFinite(v) ? '' : Math.max(0, v)) }} onKeyDown={(e)=>{ if (e.key === 'Enter') sellPicked() }} onWheel={(e)=>e.currentTarget.blur()} className="input w-40" />
                  {sellTeam && (() => {
                    const sm = state?.summary?.[sellTeam]
                    if (!sm) return null
                    const pts = sellPoints === '' ? null : Number(sellPoints)
                    const min = state?.settings?.minBid ?? 100
                    const msg = sm.slotsLeft <= 0 ? `✗ ${sellTeam} squad is full`
                      : pts === null ? `Max bid ${sm.maxBid} · ${sm.remaining} left`
                      : pts % 100 ? '✗ Must be a multiple of 100'
                      : pts < min ? `✗ Below minimum bid (${min})`
                      : pts > sm.maxBid ? `✗ Over max bid ${sm.maxBid}`
                      : `✓ OK · ${sm.remaining - pts} left after`
                    return <div className={`text-xs mt-1 ${msg.startsWith('✗') ? 'text-red-300' : 'text-muted'}`}>{msg}</div>
                  })()}
                </div>
                <button onClick={sellPicked} disabled={!picked || pickedAnimating || !sellTeam || sellPoints === ''} className="btn-primary">Save Sale</button>
                <button onClick={markUnsold} disabled={!picked || pickedAnimating} className="btn border border-gold/60 text-gold hover:bg-gold/10">Mark Unsold</button>
                {(() => {
                  const key = norm(picked?.fullName || '')
                  const entry = (state?.unsold || []).find(u => norm(u.fullName) === key)
                  const canMarkUnassigned = !!picked && entry && !entry.unassigned && Math.max(1, Number(entry.rounds || 1)) >= 2
                  return (
                    <button onClick={markUnassigned} disabled={!canMarkUnassigned} className="btn border border-red-500/50 text-red-300 hover:bg-red-500/10">Mark Unassigned</button>
                  )
                })()}
              </div>
            </div>
            )}

            {activeTab==='auction' && state?.sold && <SendSoldCards sold={state.sold} regs={regs} />}

            {activeTab==='budgets' && (
            <div className="card p-5">
              <div className="font-display text-2xl tracking-display text-fg mb-3">Team Budgets</div>
              <div className="mb-4 p-3 bg-brand/10 border border-brand/30 rounded-lg">
                <div className="text-brand-soft text-sm">
                  <strong>Rules:</strong> squad of {state?.settings?.squadSize ?? 11} including base players · base fee {state?.settings?.feeBelow35 ?? 2500} ({SLOT_LABEL.below35}) / {state?.settings?.fee35 ?? 1000} ({SLOT_LABEL['35plus']}) · minimum bid {state?.settings?.minBid ?? 100}.
                  <strong> Max bid</strong> keeps {state?.settings?.minBid ?? 100} aside for every other empty slot.
                </div>
              </div>
              <div className="grid md:grid-cols-4 gap-3">
                {Object.entries(state?.summary || {}).map(([name, sm]) => {
                  const logo = teamLogo(name)
                  return (
                    <div key={name} className="rounded-lg border border-line p-3 bg-surface-2">
                      <div className="mb-2 flex items-center gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {logo && <img src={logo} alt="" className="h-9 w-9 rounded-md object-cover" />}
                        <div className="font-display text-2xl tracking-display text-fg leading-none">{name}</div>
                      </div>
                      <div className="text-muted text-sm">Budget: {sm.budget}</div>
                      <div className="text-muted text-sm">Base fee: {sm.baseFee}</div>
                      <div className="text-muted text-sm">Auction spend: {sm.spent}</div>
                      <div className="text-fg text-sm font-semibold">Remaining: {sm.remaining}</div>
                      <div className="text-gold text-sm">Max bid: {sm.slotsLeft > 0 ? sm.maxBid : '—'}</div>
                      <div className="text-muted text-sm">Players: {sm.players}/{state?.settings?.squadSize ?? 11}</div>
                    </div>
                  )
                })}
              </div>
              <div className="mt-3 flex items-center gap-3">
                <div className="text-muted text-sm">Unsold Queue: {unsoldQueue.length}</div>
                <div className="text-muted text-sm">Unassigned: {(state?.unsold || []).filter(u => u.unassigned).length}</div>
                <button onClick={clearUnsold} className="btn-secondary text-sm">Clear Unsold</button>
                <button onClick={restoreUnassigned} className="btn-secondary text-sm">Restore Unassigned</button>
                <button onClick={downloadTeamsPdf} className="btn-secondary text-sm">Download Teams PDF</button>
              </div>
              <WithdrawForm
                names={regs.map(r => r.fullName.trim()).filter(n => !(state?.withdrawn || []).some(w => norm(w.fullName) === norm(n)) && !state?.sold?.[norm(n)])}
                onWithdraw={async (fullName, reason) => { const r = await api('withdraw', { fullName, reason }); if (!failed(r)) { notify(`${fullName} withdrawn from the auction`, 'success'); return true } return false }}
              />
              {(state?.withdrawn || []).length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-muted">Withdrawn (not in the auction):</span>
                  {(state?.withdrawn || []).map(w => (
                    <span key={w.fullName} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1 text-fg" title={w.reason || ''}>
                      {w.fullName}{w.reason ? <span className="text-muted">· {w.reason}</span> : null}
                      <button type="button" className="text-gold hover:underline" onClick={async () => { const r = await api('reinstate', { fullName: w.fullName }); if (!failed(r)) notify(`${w.fullName} is back in the pool`, 'success') }}>Reinstate</button>
                    </span>
                  ))}
                </div>
              )}

              <AvailabilityList
                notes={state?.availability || {}}
                names={regs.map(r => r.fullName.trim())}
                onSave={async (fullName, text) => { const r = await api('setAvailability', { fullName, text }); if (!failed(r)) notify(text ? `Saved for ${fullName}` : `Cleared for ${fullName}`, 'success'); return !failed(r) }}
              />

              <div className="mt-6 grid md:grid-cols-2 gap-4">
                {Object.entries(state?.summary || {}).map(([name, s]) => (
                  <div key={name} className="rounded-lg border border-line bg-surface-2">
                    <div className="p-4 border-b border-line flex items-center justify-between">
                      <div>
                        <div className="font-display text-3xl tracking-display text-fg">{name}</div>
                        {(() => {
                          const sm = s as TeamSummary
                          return (
                            <>
                              <div className="text-muted text-sm">Budget: {sm.budget} • Spent: {sm.spent + sm.baseFee} • Remaining: {sm.remaining} • Players: {sm.players}/{state?.settings?.squadSize ?? 11}</div>
                              <div className="text-gold text-xs mt-1">Max bid: {sm.slotsLeft > 0 ? sm.maxBid : 'squad full'} • Slots left: {sm.slotsLeft}</div>
                            </>
                          )
                        })()}
                        <div className="text-muted text-xs mt-1">Owner: {state?.owners?.[name]?.name || '—'} {state?.owners?.[name] ? (state?.owners?.[name]?.playing ? '(Playing)' : '(Non-playing)') : ''}</div>
                      </div>
                      <button onClick={() => loadAll()} className="btn-primary text-sm">Refresh</button>
                    </div>
                    <div className="p-4">
                      {(state?.retentions?.[name] || []).length > 0 && (
                        <div className="mb-3">
                          <div className="text-xs font-semibold uppercase tracking-wider text-muted mb-2">Base Players (Retained)</div>
                          <div className="grid gap-2">
                            {(state?.retentions?.[name] || []).map((r, i) => {
                              const slot = slotOf(r, ageOf)
                              const fee = slot === '35plus' ? (state?.settings?.fee35 ?? 1000) : (state?.settings?.feeBelow35 ?? 2500)
                              return (
                                <div key={i} className="grid grid-cols-[1fr_auto] items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2">
                                  <div className="text-fg truncate" title={r.fullName}>{r.fullName} <span className="text-xs text-muted">· {SLOT_LABEL[slot]}</span></div>
                                  <div className="text-muted text-sm font-medium">{fee} pts (base)</div>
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
                          <div className="text-xs font-semibold uppercase tracking-wider text-muted mb-2">Auctioned Players</div>
                          <div className="grid gap-2">
                            {(state?.teams[name]?.players || []).map((p, i) => {
                              const key = `${name}-${p.fullName}`
                              const currentValue = editingPoints[key] !== undefined ? editingPoints[key] : p.points
                              return (
                                <div key={i} className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2">
                                  <div className="text-fg truncate" title={p.fullName}>{p.fullName}</div>
                                  <input
                                    type="number"
                                    value={currentValue}
                                    onChange={(e)=>{
                                      const val = e.target.value === '' ? 0 : parseInt(e.target.value, 10)
                                      setEditingPoints(prev => ({...prev, [key]: val}))
                                    }}
                                    step={100}
                                    onWheel={(e)=>e.currentTarget.blur()}
                                    className="input w-24 px-2 py-1 text-sm"
                                  />
                                  <button onClick={()=>{
                                    updatePoints(name, p.fullName, currentValue)
                                    setEditingPoints(prev => {
                                      const newState = {...prev}
                                      delete newState[key]
                                      return newState
                                    })
                                  }} className="rounded-md bg-gold px-3 py-1 text-sm font-semibold text-ink hover:bg-gold-strong">Save</button>
                                  <button onClick={()=>removePlayer(p.fullName)} className="rounded-md border border-red-500/50 px-3 py-1 text-sm text-red-300 hover:bg-red-500/10">Delete</button>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            )}
              </>
            )}
          </>
        )}
      </div>

      {photoOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/90 backdrop-blur-sm">
          <div className="relative max-w-4xl w-full p-4">
            <button
              type="button"
              className="absolute -top-2 -right-2 btn-primary rounded-full text-sm"
              onClick={() => setPhotoOpen(false)}
            >
              Close
            </button>
            <div className="bg-surface rounded-lg p-2 flex items-center justify-center max-h-[80vh]">
              <img
                src={photoSrc}
                alt={photoAlt}
                className="max-h-[80vh] w-full object-contain rounded"
                draggable={false}
              />
            </div>
          </div>
        </div>
      )}
    </main>
    </>
  )
}

/** Availability for the player on the block, with an inline editor. */
function AvailabilityEdit({ name, note, onSave }: { name: string; note?: { text: string }; onSave: (text: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(note?.text || '')
  useEffect(() => { setEditing(false); setText(note?.text || '') }, [name, note?.text])
  if (editing) {
    return (
      <form className="flex gap-2 pt-1" onSubmit={async (e) => { e.preventDefault(); await onSave(text.trim()); setEditing(false) }}>
        <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Not available 21st–22nd" className="min-w-0 flex-1 rounded-md border border-line bg-surface px-2 py-1 text-sm text-fg" />
        <button className="btn-primary text-xs">Save</button>
        <button type="button" className="text-xs text-muted underline" onClick={() => setEditing(false)}>Cancel</button>
      </form>
    )
  }
  return (
    <div className="flex items-center gap-2 pt-1">
      {note?.text ? <AvailabilityNote note={note as any} className="px-2 py-1 text-sm font-semibold" dot={8} all /> : <span className="text-sm text-muted">Availability: not known</span>}
      <button type="button" className="text-xs text-gold underline" onClick={() => setEditing(true)}>{note?.text ? 'Edit' : 'Add'}</button>
    </div>
  )
}

/** All availability notes, on the setup tab. Shown with the player on the block on every screen. */
function AvailabilityList({ notes, names, onSave }: { notes: Availability; names: string[]; onSave: (fullName: string, text: string) => Promise<boolean> }) {
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const list = Object.values(notes).sort((a, b) => a.fullName.localeCompare(b.fullName))
  return (
    <div className="mt-4 rounded-lg border border-line bg-surface-2 p-3 text-sm">
      <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setOpen(!open)}>
        <span className="font-semibold text-fg">Availability notes ({list.length})</span>
        <span className="text-muted">{open ? 'Hide' : 'Show'} · big screens show only players who are unavailable or partly available</span>
      </button>
      {open && (
        <>
          <form
            className="mt-3 flex flex-wrap gap-2"
            onSubmit={async (e) => { e.preventDefault(); if (!name.trim()) return; if (await onSave(name.trim(), text.trim())) { setName(''); setText('') } }}
          >
            <input list="avail-names" value={name} onChange={(e) => { setName(e.target.value); const n = notes[e.target.value.toLowerCase().replace(/\s+/g, ' ').trim()]; if (n) setText(n.text) }} placeholder="Player" className="w-56 rounded-md border border-line bg-surface px-2 py-1 text-fg" />
            <datalist id="avail-names">{names.map((n) => <option key={n} value={n} />)}</datalist>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Note (empty clears it)" className="min-w-0 flex-1 rounded-md border border-line bg-surface px-2 py-1 text-fg" />
            <button className="btn-primary text-xs">Save</button>
          </form>
          <div className="mt-3 grid gap-1.5 md:grid-cols-2">
            {list.map((n) => (
              <div key={n.fullName} className="flex items-center gap-2">
                <span className="w-44 shrink-0 truncate text-fg">{n.fullName}</span>
                <AvailabilityNote note={n} className="min-w-0 flex-1 px-2 py-0.5 text-xs" dot={7} all />
                <button type="button" className="text-xs text-gold underline" onClick={() => { setName(n.fullName); setText(n.text) }}>Edit</button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

/** Take a registered player out of the auction (e.g. not available for the tournament). Reinstate undoes it. */
function WithdrawForm({ names, onWithdraw }: { names: string[]; onWithdraw: (fullName: string, reason: string) => Promise<boolean> }) {
  const [name, setName] = useState('')
  const [reason, setReason] = useState('')
  return (
    <form
      className="mt-3 flex flex-wrap items-center gap-2 text-sm"
      onSubmit={async (e) => {
        e.preventDefault()
        const n = names.find((x) => x.toLowerCase() === name.trim().toLowerCase())
        if (!n) return
        if (await onWithdraw(n, reason.trim())) { setName(''); setReason('') }
      }}
    >
      <span className="text-muted">Withdraw a player:</span>
      <input list="withdraw-names" value={name} onChange={(e) => setName(e.target.value)} placeholder="Player" className="w-56 rounded-md border border-line bg-surface px-2 py-1 text-fg" />
      <datalist id="withdraw-names">{names.map((n) => <option key={n} value={n} />)}</datalist>
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional)" className="w-56 rounded-md border border-line bg-surface px-2 py-1 text-fg" />
      <button className="btn-secondary text-xs" disabled={!names.some((x) => x.toLowerCase() === name.trim().toLowerCase())}>Withdraw</button>
    </form>
  )
}
