import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { kv } from '@/lib/kv'
import { listFans } from '@/lib/fans'
import { bulkCounts, MIN_TO_QUALIFY } from '@/lib/bulkPredictions'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Admin only: who has joined /play, with their predictions and points (includes phone numbers).
export async function GET(req: Request) {
  const denied = requireAdmin(req)
  if (denied) return denied
  const [fans, counts, points] = await Promise.all([listFans(), bulkCounts(), kv.hgetall('pred:leaderboard:v1')])
  const rows = fans
    .map((f) => ({ ...f, predicted: counts[f.phone] || 0, points: Number(points[f.phone]) || 0 }))
    .map((f) => ({ ...f, qualified: f.predicted >= MIN_TO_QUALIFY }))
    .sort((a, b) => String(b.joinedAt || '').localeCompare(String(a.joinedAt || '')))
  return NextResponse.json({ minToQualify: MIN_TO_QUALIFY, count: rows.length, fans: rows })
}
