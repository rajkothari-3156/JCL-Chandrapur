// The availability line for the player on the block (desk, presentation, OBS).
import React from 'react'
import { availabilityTone, type AvailabilityNote as Note } from '@/lib/availability'

const TONE = {
  ok: { box: 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200', dot: 'bg-emerald-400' },
  partial: { box: 'border-amber-400/70 bg-amber-500/15 text-amber-100', dot: 'bg-amber-400' },
  out: { box: 'border-red-400/70 bg-red-500/20 text-red-100', dot: 'bg-red-400' },
}

/** `all` also shows fully available players (desk only); the big screens show only limits and absences. */
export function AvailabilityNote({ note, className = '', dot = 14, all = false }: { note?: Note | null; className?: string; dot?: number; all?: boolean }) {
  if (!note?.text) return null
  const tone = availabilityTone(note.text)
  if (tone === 'ok' && !all) return null
  const t = TONE[tone]
  return (
    <div className={`flex items-center gap-[0.6em] rounded-[0.6em] border-2 ${t.box} ${className}`}>
      <span className={`shrink-0 rounded-full ${t.dot}`} style={{ width: dot, height: dot }} />
      <span className="min-w-0">{note.text}</span>
    </div>
  )
}
