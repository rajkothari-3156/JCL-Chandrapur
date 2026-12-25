'use client'

// Full-screen JCL Fantasy top 10 for the LED wall. Points change when a match scorecard is uploaded on the desk.
import React, { useEffect, useState } from 'react'

const TOP = 10
const POLL_MS = 20000
type Board = { scoring: boolean; teams: number; matches: number; top: { rank: number; name: string; points: number }[] }

export default function FantasyBoard({ on }: { on: boolean }) {
  const [board, setBoard] = useState<Board | null>(null)

  // Only asks while it is on the wall. If a check fails, the last board stays up.
  useEffect(() => {
    if (!on) return
    let stopped = false
    const load = async () => {
      try {
        const res = await fetch('/api/fantasy', { cache: 'no-store' })
        if (!res.ok) return
        const j = await res.json()
        const b = j.leaderboard
        if (!stopped && b) setBoard({ scoring: b.scoring, teams: b.teams, matches: (j.matches || []).length, top: (b.top || []).slice(0, TOP) })
      } catch {}
    }
    load()
    const t = setInterval(load, POLL_MS)
    return () => { stopped = true; clearInterval(t) }
  }, [on])

  const ready = !!board?.scoring && board.top.length > 0
  return (
    <div data-fantasy className="flex h-full flex-col bg-ink text-fg">
      <div className="shrink-0 bg-gold py-[2vmin] text-center font-display text-[9vmin] uppercase leading-none tracking-display text-ink">JCL Fantasy League</div>
      {ready ? (
        <>
          <div className="shrink-0 py-[2vmin] text-center text-[4.5vmin] font-bold leading-none text-muted">
            Top {board.top.length} of {board.teams} teams{board.matches > 0 && ` · after ${board.matches} ${board.matches === 1 ? 'match' : 'matches'}`}
          </div>
          <ol className="grid min-h-0 flex-1 grid-flow-col grid-cols-2 grid-rows-5 gap-[1.6vmin] px-[3vmin] pb-[3vmin]">
            {board.top.map((r, i) => (
              <li key={i} className={`flex min-h-0 min-w-0 items-center gap-[2vmin] rounded-[1.5vmin] px-[2.5vmin] ${r.rank === 1 ? 'bg-gold text-ink' : 'bg-surface-2'}`}>
                <span className={`w-[7vmin] shrink-0 font-display text-[8vmin] leading-none ${r.rank === 1 ? '' : 'text-gold'}`}>{r.rank}</span>
                <span data-name className="line-clamp-2 min-w-0 flex-1 text-[min(5.5vmin,3.4vw)] font-bold leading-tight">{r.name}</span>
                <span className="shrink-0 font-display text-[8vmin] leading-none">{r.points}</span>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-[3vmin] px-[5vmin] text-center">
          {board && <div className="font-display text-[22vmin] leading-none text-gold">{board.teams} teams</div>}
          <div className="text-[6vmin] font-bold leading-tight">{board ? 'Points will appear here after the first match' : 'Loading points…'}</div>
        </div>
      )}
    </div>
  )
}
