'use client'

import { useState, useEffect } from 'react'
import Papa from 'papaparse'
import { Trophy, TrendingUp, Target, Award } from 'lucide-react'
import BattingLeaderboard from '@/components/BattingLeaderboard'
import BowlingLeaderboard from '@/components/BowlingLeaderboard'
import FieldingLeaderboard from '@/components/FieldingLeaderboard'
import MVPLeaderboard from '@/components/MVPLeaderboard'
import Navbar from '@/components/layout/Navbar'
import Footer from '@/components/layout/Footer'
import PageHeader from '@/components/layout/PageHeader'

type LeaderboardType = 'batting' | 'bowling' | 'fielding' | 'mvp'

export default function StatsPage() {
  const [year, setYear] = useState<'2023' | '2024' | '2025'>('2025')
  const [category, setCategory] = useState<LeaderboardType>('batting')
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  useEffect(() => {
    loadData()
  }, [year, category])

  const loadData = async () => {
    setLoading(true)
    const tournamentId = year === '2023' ? '840910' : year === '2024' ? '1243558' : '1755406'
    const filename = `${tournamentId}_${category}_leaderboard.csv`
    
    try {
      const response = await fetch(`/data/${filename}`)
      const csvText = await response.text()
      
      Papa.parse(csvText, {
        header: true,
        skipEmptyLines: true,
        complete: (results: any) => {
          setData(results.data)
          setLoading(false)
        },
        error: (error: any) => {
          console.error('Error parsing CSV:', error)
          setLoading(false)
        }
      })
    } catch (error) {
      console.error('Error loading data:', error)
      setLoading(false)
    }
  }

  const categories = [
    { id: 'batting' as LeaderboardType, name: 'Batting', icon: Trophy },
    { id: 'bowling' as LeaderboardType, name: 'Bowling', icon: Target },
    { id: 'fielding' as LeaderboardType, name: 'Fielding', icon: TrendingUp },
    { id: 'mvp' as LeaderboardType, name: 'MVP', icon: Award },
  ]

  const years = ['2025', '2024', '2023'] as const

  return (
    <>
      <Navbar />
      <main className="container-page py-10 md:py-14">
        <PageHeader
          eyebrow="JCL 2026 · Past seasons"
          title="Leaderboards"
          subtitle="Batting, bowling, fielding and MVP rankings from every JCL season."
        />

        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Season selector */}
          <div role="tablist" aria-label="Season" className="inline-flex rounded-xl border border-line bg-surface p-1">
            {years.map((y) => (
              <button
                key={y}
                role="tab"
                aria-selected={year === y}
                onClick={() => setYear(y)}
                className={`min-h-[44px] rounded-lg px-5 font-display text-xl tracking-display transition-colors duration-200 ${
                  year === y ? 'bg-gold text-ink' : 'text-muted hover:text-fg'
                }`}
              >
                {y}
              </button>
            ))}
          </div>

          {/* Category tabs */}
          <div role="tablist" aria-label="Category" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {categories.map((cat) => {
              const Icon = cat.icon
              const active = category === cat.id
              return (
                <button
                  key={cat.id}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(cat.id)}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-4 font-semibold transition-colors duration-200 ${
                    active ? 'border-brand bg-brand/15 text-brand-soft' : 'border-line bg-surface text-muted hover:text-fg'
                  }`}
                >
                  <Icon size={18} aria-hidden />
                  {cat.name}
                </button>
              )
            })}
          </div>
        </div>

        <label className="mb-6 block max-w-md">
          <span className="sr-only">Search player</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search player by name…"
            className="input"
          />
        </label>

        <div className="card p-4 md:p-6">
          {loading ? (
            <div className="py-12 text-center" role="status">
              <div className="inline-block h-10 w-10 animate-spin rounded-full border-2 border-line border-t-gold" />
              <p className="mt-4 text-muted">Loading leaderboard…</p>
            </div>
          ) : (
            <>
              {category === 'batting' && <BattingLeaderboard data={data} search={search} />}
              {category === 'bowling' && <BowlingLeaderboard data={data} search={search} />}
              {category === 'fielding' && <FieldingLeaderboard data={data} search={search} />}
              {category === 'mvp' && <MVPLeaderboard data={data} search={search} />}
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  )
}
