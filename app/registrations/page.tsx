'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Papa from 'papaparse'
import Navbar from '@/components/layout/Navbar'

type Registration = {
  timestamp: string | null
  fullName: string
  age: string | number | null
  contact: string | null
  playingStyle: string | null
  tshirtSize: string | null
  photoUrl: string | null
  serialNumber?: number
}

export default function RegistrationsPage() {
  const [data, setData] = useState<Registration[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [cached, setCached] = useState<boolean | null>(null)
  const [appended, setAppended] = useState<number | null>(null)
  const [mapping, setMapping] = useState<any | null>(null)
  const [stats2025, setStats2025] = useState<Record<string, any[]>>({})
  const [stats2024, setStats2024] = useState<Record<string, any[]>>({})
  const [stats2023, setStats2023] = useState<Record<string, any[]>>({})
  const [modalOpen, setModalOpen] = useState(false)
  const [modalLoading, setModalLoading] = useState(false)
  const [selectedName, setSelectedName] = useState<string>('')
  const [modalError, setModalError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'batting' | 'bowling' | 'fielding' | 'mvp'>('fielding')
  const [photoOpen, setPhotoOpen] = useState(false)
  const [photoSrc, setPhotoSrc] = useState<string>('')
  const [photoAlt, setPhotoAlt] = useState<string>('')
  const [zoom, setZoom] = useState<number>(1)
  const [tx, setTx] = useState<number>(0)
  const [ty, setTy] = useState<number>(0)
  const [panning, setPanning] = useState<boolean>(false)
  const [last, setLast] = useState<{ x: number; y: number } | null>(null)

  // Photo URL helpers: support Google Drive and direct URLs (like SurveyHeart)
  const extractDriveId = (url: string): string | null => {
    if (!url) return null
    try {
      // Pattern: https://drive.google.com/file/d/FILE_ID/view...
      const m1 = url.match(/drive\.google\.com\/file\/d\/([^/]+)/)
      if (m1 && m1[1]) return m1[1]
      // Pattern: ...?id=FILE_ID (open or uc)
      const u = new URL(url)
      const id = u.searchParams.get('id')
      if (id) return id
      // Already a uc link with id param in path (rare)
      const m2 = url.match(/[?&]id=([^&]+)/)
      if (m2 && m2[1]) return m2[1]
      return null
    } catch {
      return null
    }
  }

  const isGoogleDrive = (url: string): boolean => {
    return url.includes('drive.google.com')
  }

  const driveThumbUrl = (url: string): string => {
    if (!url) return ''
    // If it's not a Google Drive URL, return as-is (e.g., SurveyHeart S3 URLs)
    if (!isGoogleDrive(url)) return url
    const id = extractDriveId(url)
    // Use Drive's thumbnail endpoint when we have an id; fall back to original
    return id ? `https://drive.google.com/thumbnail?id=${id}&sz=w200` : url
  }

  const driveViewUrl = (url: string): string => {
    if (!url) return ''
    // If it's not a Google Drive URL, return as-is
    if (!isGoogleDrive(url)) return url
    const id = extractDriveId(url)
    return id ? `https://drive.google.com/uc?export=view&id=${id}` : url
  }

  useEffect(() => {
    const load = async (force = false) => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/registrations${force ? '?refresh=1' : ''}`, { cache: 'no-store' })
        const json = await res.json()
        if (!res.ok) throw new Error(json?.error || 'Failed to load')
        setData(json.data as Registration[])
        setCached(Boolean(json.cached))
        setAppended(typeof json.appended === 'number' ? json.appended : null)
        
        // Debug: Log first 3 photoUrl values
        console.log('[registrations] Photo URL samples:', 
          (json.data as Registration[]).slice(0, 3).map(r => ({
            name: r.fullName,
            photoUrl: r.photoUrl,
            hasPhoto: !!r.photoUrl,
            thumbUrl: r.photoUrl ? driveThumbUrl(r.photoUrl) : null,
            extractedId: r.photoUrl ? extractDriveId(r.photoUrl) : null
          }))
        )
      } catch (e: any) {
        setError(e?.message ?? 'Unknown error')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const handleRefresh = async () => {
    await (async () => {
      setAppended(null)
      setCached(null)
      setLoading(true)
      setError(null)
      try {
        const res = await fetch('/api/registrations?refresh=1', { cache: 'no-store' })
        const json = await res.json()
        if (!res.ok) throw new Error(json?.error || 'Failed to refresh')
        setData(json.data as Registration[])
        setCached(Boolean(json.cached))
        setAppended(typeof json.appended === 'number' ? json.appended : null)
      } catch (e: any) {
        setError(e?.message ?? 'Unknown error')
      } finally {
        setLoading(false)
      }
    })()
  }

  // Create alphabetically sorted list with serial numbers
  const sortedData = useMemo(() => {
    const sorted = [...data].sort((a, b) => a.fullName.localeCompare(b.fullName))
    return sorted.map((player, index) => ({
      ...player,
      serialNumber: index + 1
    }))
  }, [data])

  const filtered = sortedData.filter((r: Registration) =>
    [r.fullName, r.playingStyle, r.tshirtSize]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(search.toLowerCase())
  )

  const downloadCSV = async () => {
    try {
      // Load stats data directly and get the actual data
      const loadedStats = await loadStatsForCSV()
      
      console.log('[CSV Export] Stats loaded:', {
        batting2024Count: loadedStats.stats2024.batting?.length || 0,
        bowling2024Count: loadedStats.stats2024.bowling?.length || 0,
        batting2023Count: loadedStats.stats2023.batting?.length || 0,
        bowling2023Count: loadedStats.stats2023.bowling?.length || 0,
        hasMappings: !!loadedStats.mapping
      })
      
      const csvData = sortedData.map(r => {
        const normSel = normalizeName(r.fullName)
        
        // Get mapped names for this player
        const map = loadedStats.mapping || {}
        const m2423 = map.jcl_2024_to_2023 || {}
        const m2324 = map.jcl_2023_to_2024 || {}
        const regTo24 = map.reg_to_2024 || {}
        const regTo23 = map.reg_to_2023 || {}
        
        const keys2024 = Object.keys(m2423 || {})
        const key2024 = keys2024.find(k => normalizeName(k) === normSel)
        const mapped23Candidates: string[] = key2024 ? (m2423[key2024] || []) : []
        
        const keys2023 = Object.keys(m2324 || {})
        const key2023 = keys2023.find(k => normalizeName(k) === normSel)
        const mapped24Candidates: string[] = key2023 ? (m2324[key2023] || []) : []
        
        const reg24Keys = Object.keys(regTo24)
        const regKey24 = reg24Keys.find(k => normalizeName(k) === normSel)
        const regMapped24: string[] = regKey24 ? (regTo24[regKey24] || []) : []
        
        const reg23Keys = Object.keys(regTo23)
        const regKey23 = reg23Keys.find(k => normalizeName(k) === normSel)
        const regMapped23: string[] = regKey23 ? (regTo23[regKey23] || []) : []
        
        const regTo25 = map.reg_to_2025 || {}
        const regKey25 = Object.keys(regTo25).find(k => normalizeName(k) === normSel)
        const names25 = [r.fullName, ...(regKey25 ? regTo25[regKey25] : [])].map(normalizeName)
        const names24 = [r.fullName, ...mapped24Candidates, ...regMapped24].map(normalizeName)
        const names23 = [r.fullName, ...mapped23Candidates, ...regMapped23].map(normalizeName)
        
        // Get stats for 2025, 2024 and 2023
        const batting2025 = (loadedStats.stats2025.batting || []).find((s: any) => names25.includes(normalizeName(s.name || s.Name || '')))
        const bowling2025 = (loadedStats.stats2025.bowling || []).find((s: any) => names25.includes(normalizeName(s.name || s.Name || '')))
        const batting2024 = (loadedStats.stats2024.batting || []).find((s: any) => names24.includes(normalizeName(s.name || s.Name || '')))
        const bowling2024 = (loadedStats.stats2024.bowling || []).find((s: any) => names24.includes(normalizeName(s.name || s.Name || '')))
        const fielding2024 = (loadedStats.stats2024.fielding || []).find((s: any) => names24.includes(normalizeName(s.name || s.Name || '')))
        
        const batting2023 = (loadedStats.stats2023.batting || []).find((s: any) => names23.includes(normalizeName(s.name || s.Name || '')))
        const bowling2023 = (loadedStats.stats2023.bowling || []).find((s: any) => names23.includes(normalizeName(s.name || s.Name || '')))
        const fielding2023 = (loadedStats.stats2023.fielding || []).find((s: any) => names23.includes(normalizeName(s.name || s.Name || '')))
        
        return {
          'Serial #': r.serialNumber || '',
          'Name': r.fullName || '',
          'Age': r.age ?? '',
          'Playing Style': r.playingStyle ?? '',
          'Total Runs (2025)': batting2025?.total_runs || '',
          'Total Wickets (2025)': bowling2025?.total_wickets || '',
          'Total Runs (2024)': batting2024?.total_runs || '',
          'Total Wickets (2024)': bowling2024?.total_wickets || ''
        }
      })
      
      const csv = Papa.unparse(csvData)
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
      const link = document.createElement('a')
      const url = URL.createObjectURL(blob)
      link.setAttribute('href', url)
      link.setAttribute('download', `jcl-registrations-with-stats-${new Date().toISOString().split('T')[0]}.csv`)
      link.style.visibility = 'hidden'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    } catch (error: any) {
      console.error('CSV generation error:', error)
      alert(`Failed to generate CSV: ${error?.message || 'Unknown error'}`)
    }
  }

  const downloadPDF = () => {
    // Use browser's print functionality to save as PDF
    window.print()
  }

  const normalizeName = (name: string) => name.toLowerCase().replace(/\s+/g, ' ').trim()

  // Load stats data for CSV export - returns the actual data instead of relying on state
  const loadStatsForCSV = async () => {
    const loadCsv = async (path: string) => {
      const text = await (await fetch(path, { cache: 'no-store' })).text()
      const parsed = Papa.parse(text, { header: true, skipEmptyLines: true })
      return (parsed.data as any[])
    }

    // Load mapping
    let loadedMapping = mapping
    if (!loadedMapping) {
      try {
        const res = await fetch('/data/name_mapping.json', { cache: 'no-store' })
        if (res.ok) {
          loadedMapping = await res.json()
          setMapping(loadedMapping)
        } else {
          loadedMapping = {}
        }
      } catch {
        loadedMapping = {}
      }
    }

    // Load all stats categories
    const categories = ['batting', 'bowling', 'fielding', 'mvp'] as const
    const loaded2025: Record<string, any[]> = { ...stats2025 }
    const loaded2024: Record<string, any[]> = { ...stats2024 }
    const loaded2023: Record<string, any[]> = { ...stats2023 }

    const loaders: Array<Promise<void>> = []
    for (const cat of categories) {
      if (!loaded2025[cat]) {
        loaders.push(
          loadCsv(`/data/1755406_${cat}_leaderboard.csv`).then(rows => {
            loaded2025[cat] = rows
            setStats2025(prev => ({ ...prev, [cat]: rows }))
          }).catch(() => {
            loaded2025[cat] = []
            setStats2025(prev => ({ ...prev, [cat]: [] }))
          })
        )
      }
      if (!loaded2024[cat]) {
        loaders.push(
          loadCsv(`/data/1243558_${cat}_leaderboard.csv`).then(rows => {
            loaded2024[cat] = rows
            setStats2024(prev => ({ ...prev, [cat]: rows }))
          }).catch(() => {
            loaded2024[cat] = []
            setStats2024(prev => ({ ...prev, [cat]: [] }))
          })
        )
      }
      if (!loaded2023[cat]) {
        loaders.push(
          loadCsv(`/data/840910_${cat}_leaderboard.csv`).then(rows => {
            loaded2023[cat] = rows
            setStats2023(prev => ({ ...prev, [cat]: rows }))
          }).catch(() => {
            loaded2023[cat] = []
            setStats2023(prev => ({ ...prev, [cat]: [] }))
          })
        )
      }
    }
    
    if (loaders.length) await Promise.allSettled(loaders)

    return {
      mapping: loadedMapping,
      stats2025: loaded2025,
      stats2024: loaded2024,
      stats2023: loaded2023
    }
  }

  // Lazy-load mapping and CSVs once when a player is first opened
  const ensureAuxData = async () => {
    if (!mapping) {
      try {
        const res = await fetch('/data/name_mapping.json', { cache: 'no-store' })
        if (res.ok) {
          setMapping(await res.json())
        } else {
          setMapping({})
        }
      } catch {
        setMapping({})
      }
    }
    const loadCsv = async (path: string) => {
      const text = await (await fetch(path, { cache: 'no-store' })).text()
      const parsed = Papa.parse(text, { header: true, skipEmptyLines: true })
      return (parsed.data as any[])
    }
    // Load all categories for 2025 (1755406), 2024 (1243558) and 2023 (840910)
    const loaders: Array<Promise<void>> = []
    const categories = ['batting', 'bowling', 'fielding', 'mvp'] as const
    for (const cat of categories) {
      if (!stats2025[cat]) {
        loaders.push(
          loadCsv(`/data/1755406_${cat}_leaderboard.csv`).then(rows => {
            setStats2025(prev => ({ ...prev, [cat]: rows }))
          }).catch(() => setStats2025(prev => ({ ...prev, [cat]: [] })))
        )
      }
      if (!stats2024[cat]) {
        loaders.push(
          loadCsv(`/data/1243558_${cat}_leaderboard.csv`).then(rows => {
            setStats2024(prev => ({ ...prev, [cat]: rows }))
          }).catch(() => setStats2024(prev => ({ ...prev, [cat]: [] })))
        )
      }
      if (!stats2023[cat]) {
        loaders.push(
          loadCsv(`/data/840910_${cat}_leaderboard.csv`).then(rows => {
            setStats2023(prev => ({ ...prev, [cat]: rows }))
          }).catch(() => setStats2023(prev => ({ ...prev, [cat]: [] })))
        )
      }
    }
    if (loaders.length) await Promise.allSettled(loaders)
  }

  const onClickPlayer = async (name: string) => {
    setSelectedName(name)
    setModalOpen(true)
    setModalLoading(true)
    setModalError(null)
    try {
      await ensureAuxData()
    } catch (e: any) {
      setModalError(e?.message ?? 'Failed to load stats')
    } finally {
      setModalLoading(false)
    }
  }

  const matchedStats = useMemo(() => {
    if (!selectedName) return { y2025: [], y2024: [], y2023: [] }
    const normSel = normalizeName(selectedName)

    // Derive candidate names from mapping if available
    const map = mapping || {}
    const m2423 = map.jcl_2024_to_2023 || {}
    const m2324 = map.jcl_2023_to_2024 || {}
    const regTo24 = map.reg_to_2024 || {}
    const regTo23 = map.reg_to_2023 || {}

    // find closest key by normalization
    const keys2024 = Object.keys(m2423 || {})
    const key2024 = keys2024.find(k => normalizeName(k) === normSel)
    const mapped23Candidates: string[] = key2024 ? (m2423[key2024] || []) : []

    const keys2023 = Object.keys(m2324 || {})
    const key2023 = keys2023.find(k => normalizeName(k) === normSel)
    const mapped24Candidates: string[] = key2023 ? (m2324[key2023] || []) : []

    // registration -> season mappings (selectedName comes from registration list)
    const reg24Keys = Object.keys(regTo24)
    const regKey24 = reg24Keys.find(k => normalizeName(k) === normSel)
    const regMapped24: string[] = regKey24 ? (regTo24[regKey24] || []) : []

    const reg23Keys = Object.keys(regTo23)
    const regKey23 = reg23Keys.find(k => normalizeName(k) === normSel)
    const regMapped23: string[] = regKey23 ? (regTo23[regKey23] || []) : []

    const regTo25 = map.reg_to_2025 || {}
    const regKey25 = Object.keys(regTo25).find(k => normalizeName(k) === normSel)
    const names25 = [selectedName, ...(regKey25 ? regTo25[regKey25] : [])].map(normalizeName)
    const names24 = [selectedName, ...mapped24Candidates, ...regMapped24].map(normalizeName)
    const names23 = [selectedName, ...mapped23Candidates, ...regMapped23].map(normalizeName)

    const pick = (rows: any[] | undefined, names: string[]) => {
      if (!rows) return []
      return rows.filter(r => names.includes(normalizeName(r.name || r.Name || r['Player Name'] || '')))
    }

    return {
      y2025: pick(stats2025[activeTab], names25),
      y2024: pick(stats2024[activeTab], names24),
      y2023: pick(stats2023[activeTab], names23),
    }
  }, [selectedName, mapping, stats2025, stats2024, stats2023, activeTab])

  return (
    <>
      <Navbar />
      <main className="min-h-screen p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-3xl md:text-5xl font-bold text-white mb-2 drop-shadow-lg">JCL Player Registrations</h1>
          <p className="text-orange-100">Live data from Google Sheets</p>
          <div className="mt-4">
            <a
              href="https://docs.google.com/forms/d/e/1FAIpQLSduJMBHaKOGQPCUtZKvnyHEVzBUFmYklrSDqXMOuCHHrrRYgA/viewform"
              target="_blank"
              rel="noreferrer"
              className="inline-block px-5 py-2 rounded-md bg-cricket-gold text-black font-semibold shadow hover:opacity-90"
            >
              Register Now
            </a>
          </div>
        </div>

        <div className="mb-4 flex items-center gap-3 flex-wrap">
          <input
            value={search}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)}
            placeholder="Search by name, style, size"
            className="w-full md:w-80 rounded-md border border-orange-800 bg-orange-900/40 text-white placeholder-orange-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-cricket-gold"
          />
          <button
            onClick={handleRefresh}
            disabled={loading}
            className="px-3 py-2 rounded-md bg-cricket-gold text-black font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
          <button
            onClick={downloadCSV}
            disabled={loading || data.length === 0}
            className="px-3 py-2 rounded-md bg-green-600 text-white font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Download CSV
          </button>
          <button
            onClick={downloadPDF}
            disabled={loading || data.length === 0}
            className="px-3 py-2 rounded-md bg-blue-600 text-white font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Print/PDF
          </button>
          <span className="text-orange-100 text-sm">{filtered.length} of {data.length}</span>
          {cached !== null && (
            <span className="text-orange-200 text-xs">{cached ? 'served from cache' : 'fresh'}</span>
          )}
          {appended !== null && appended > 0 && (
            <span className="text-orange-200 text-xs">+{appended} new</span>
          )}
        </div>

        {loading && (
          <div className="text-center text-orange-100">Loading...</div>
        )}
        {error && (
          <div className="text-center text-red-200">{error}</div>
        )}

        {!loading && !error && (
          <div className="overflow-x-auto rounded-lg shadow-lg">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="bg-cricket-lightgreen text-white">
                  <th className="px-3 py-2 text-left">#</th>
                  <th className="px-3 py-2 text-left">Name</th>
                  <th className="px-3 py-2 text-left">Age</th>
                  <th className="px-3 py-2 text-left">Contact</th>
                  <th className="px-3 py-2 text-left">Playing Style</th>
                  <th className="px-3 py-2 text-left">T-shirt Size</th>
                  <th className="px-3 py-2 text-left">Photo</th>
                  <th className="px-3 py-2 text-left">Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r, i) => (
                  <tr key={i} className={i % 2 ? 'bg-orange-900/30' : 'bg-orange-900/10'}>
                    <td className="px-3 py-2 text-orange-100">{r.serialNumber}</td>
                    <td className="px-3 py-2 text-orange-100 font-medium">
                      <button
                        className="hover:underline text-cricket-gold"
                        onClick={() => onClickPlayer(r.fullName)}
                        title="View stats"
                      >
                        {r.fullName}
                      </button>
                    </td>
                    <td className="px-3 py-2 text-orange-100">{r.age ?? ''}</td>
                    <td className="px-3 py-2 text-orange-100">
                      {r.contact ? (
                        <a className="text-cricket-gold hover:underline" href={`tel:${r.contact}`}>{r.contact}</a>
                      ) : ''}
                    </td>
                    <td className="px-3 py-2 text-orange-100">{r.playingStyle ?? ''}</td>
                    <td className="px-3 py-2 text-orange-100">{r.tshirtSize ?? ''}</td>
                    <td className="px-3 py-2 text-orange-100">
                      {r.photoUrl ? (
                        <button
                          type="button"
                          className="group inline-flex items-center gap-2 focus:outline-none"
                          onClick={() => {
                            console.log('[photo-click]', { name: r.fullName, photoUrl: r.photoUrl, driveId: extractDriveId(r.photoUrl || ''), viewUrl: driveViewUrl(r.photoUrl || '') })
                            const direct = driveViewUrl(r.photoUrl || '') || ''
                            setPhotoSrc(direct)
                            setPhotoAlt(r.fullName + ' photo')
                            setZoom(1)
                            setTx(0)
                            setTy(0)
                            setPanning(false)
                            setLast(null)
                            setPhotoOpen(true)
                          }}
                          title="View photo"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={driveThumbUrl(r.photoUrl) || ''}
                            alt={r.fullName + ' photo'}
                            className="h-12 w-12 object-cover rounded-md border border-orange-800/50 bg-orange-900/40"
                            loading="lazy"
                            onError={(e) => {
                              const img = e.currentTarget as HTMLImageElement
                              console.log('[photo-error]', { name: r.fullName, photoUrl: r.photoUrl, src: img.src, fallback: img.dataset.fallback })
                              // For Google Drive, try the view URL; for others, just hide
                              if (img.dataset.fallback !== '1' && isGoogleDrive(r.photoUrl || '')) {
                                img.dataset.fallback = '1'
                                img.src = driveViewUrl(r.photoUrl || '') || ''
                              } else {
                                // Show placeholder icon instead of hiding
                                img.style.display = 'none'
                                const parent = img.parentElement
                                if (parent) {
                                  parent.innerHTML = '<div class="h-12 w-12 flex items-center justify-center bg-orange-900/40 rounded-md border border-orange-800/50 text-orange-400 text-xs">No Photo</div>'
                                }
                              }
                            }}
                          />
                          <span className="sr-only">Open photo</span>
                        </button>
                      ) : (
                        <span className="text-xs text-gray-500" title={`No photo URL for ${r.fullName}`}>—</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-orange-100">{r.timestamp ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Player stats modal */}
        <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={selectedName ? `Stats: ${selectedName}` : 'Stats'}>
          {modalLoading && (
            <div className="text-orange-100 p-4">Loading stats...</div>
          )}
          {modalError && (
            <div className="text-red-200 p-4">{modalError}</div>
          )}
          {!modalLoading && !modalError && (
            <>
              <div className="mb-3 flex flex-wrap gap-2">
                {(['batting','bowling','fielding','mvp'] as const).map(tab => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`${activeTab === tab ? 'bg-cricket-gold text-black' : 'bg-orange-900/40 text-orange-100'} px-3 py-1.5 rounded-md border border-orange-800`}
                  >
                    {tab.toUpperCase()}
                  </button>
                ))}
              </div>
              <div className="flex flex-col md:flex-row -m-2">
                <StatTable full title={`JCL 2025 — ${activeTab.toUpperCase()}`} rows={matchedStats.y2025} />
              </div>
              <div className="flex flex-col md:flex-row -m-2">
                <StatTable title={`JCL 2024 — ${activeTab.toUpperCase()}`} rows={matchedStats.y2024} />
                <StatTable title={`JCL 2023 — ${activeTab.toUpperCase()}`} rows={matchedStats.y2023} />
              </div>
            </>
          )}
        </Modal>
      </div>
    </main>
    </>
  )
}

function StatTable({ title, rows, full }: { title: string; rows: any[]; full?: boolean }) {
  return (
    <div className={`w-full p-2 ${full ? '' : 'md:w-1/2'}`}>
      <div className="bg-orange-900/30 rounded-lg overflow-hidden shadow">
        <div className="bg-cricket-lightgreen text-white px-3 py-2 font-semibold">{title}</div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-orange-200">
                {/* Build dynamic headers from the first row */}
                {(() => {
                  if (!rows || rows.length === 0) return (
                    <>
                      <th className="px-3 py-2 text-left">Name</th>
                      <th className="px-3 py-2 text-left">Stats</th>
                    </>
                  )
                  const first = rows[0]
                  const exclude = new Set(['player_id','team_id','team_name'])
                  const keys = Object.keys(first).filter(k => !exclude.has(k))
                  return keys.map((k) => (
                    <th key={k} className={`px-3 py-2 ${k.toLowerCase() === 'name' ? 'text-left' : 'text-right'}`}>{k.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase())}</th>
                  ))
                })()}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr><td colSpan={6} className="px-3 py-4 text-orange-300">No records</td></tr>
              )}
              {rows.map((row, i) => {
                const exclude = new Set(['player_id','team_id','team_name'])
                const keys = Object.keys(row).filter(k => !exclude.has(k))
                return (
                  <tr key={i} className={i % 2 ? 'bg-orange-900/30' : 'bg-orange-900/10'}>
                    {keys.map((k) => (
                      <td key={k} className={`px-3 py-2 text-orange-100 ${k.toLowerCase() === 'name' ? '' : 'text-right'}`}>{row[k]}</td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative bg-green-950 border border-green-800 rounded-xl shadow-2xl max-w-5xl w-[95%] max-h-[90vh] overflow-y-auto p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-white text-xl font-bold">{title}</h2>
          <button onClick={onClose} className="text-green-200 hover:text-white">Close</button>
        </div>
        {children}
      </div>
    </div>
  )
}
