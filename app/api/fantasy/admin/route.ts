// Desk controls for fantasy scoring: which CricHeroes tournament / matches to read, refresh, and
// placing CricHeroes players the site couldn't match to a JCL player.
import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { parseScorecardPdf } from '@/lib/scorecardPdf'
import { addMatch, addUploadedMatch, liveStore, participants, mapPlayer, pool, refreshLive, removeMatch, scoring, setTournament } from '@/lib/fantasy'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function report(req: Request) {
  const live = await liveStore()
  const players = await pool(req)
  const sc = await scoring(req, players, live)
  return NextResponse.json({
    tournament: live.tournament,
    extra: live.extra,
    scannedAt: live.scannedAt,
    error: live.error,
    matches: Object.values(live.matches)
      .map((m: any) => ({ id: m.id, title: m.title, status: m.status, summary: m.summary, fetchedAt: m.fetchedAt, error: m.error || null, players: m.players.length, uploaded: Boolean(m.uploaded) }))
      .sort((a, b) => Number(b.id) - Number(a.id)),
    unmatched: sc.unmatched,
    pool: players.map((p) => ({ key: p.key, name: p.name, team: p.team })),
  })
}

export async function GET(req: Request) {
  const denied = requireAdmin(req)
  if (denied) return denied
  // ?participants=1 -> who saved a fantasy team (includes phone numbers: admin only)
  if (new URL(req.url).searchParams.get('participants')) return NextResponse.json(await participants(req))
  return report(req)
}

export async function POST(req: Request) {
  const denied = requireAdmin(req)
  if (denied) return denied
  // Scorecard PDF upload (multipart form, field "file").
  if ((req.headers.get('content-type') || '').includes('multipart/form-data')) {
    try {
      const form = await req.formData()
      const file = form.get('file')
      if (!(file instanceof Blob)) return NextResponse.json({ error: 'Choose a PDF file' }, { status: 400 })
      const name = (file as any).name || ''
      const match = await parseScorecardPdf(new Uint8Array(await file.arrayBuffer()), name)
      await addUploadedMatch(match)
    } catch (e: any) {
      return NextResponse.json({ error: e?.message || String(e) }, { status: 400 })
    }
    return report(req)
  }
  const body = await req.json().catch(() => ({}))
  try {
    if (body.action === 'setTournament') await setTournament(String(body.link || ''))
    else if (body.action === 'addMatch') await addMatch(String(body.link || ''))
    else if (body.action === 'removeMatch') await removeMatch(String(body.id || ''))
    else if (body.action === 'refresh') await refreshLive(true)
    else if (body.action === 'map') await mapPlayer(String(body.ref || ''), body.key === null || body.key === undefined ? null : String(body.key))
    else return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || String(e) }, { status: 400 })
  }
  return report(req)
}
