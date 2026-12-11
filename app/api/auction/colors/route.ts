import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { kv } from '@/lib/kv'

const COLOR_AUCTION_KEY = 'jcl:color_auction'

type ColorAuction = {
  colors: Record<string, { owner: string; bidAmount: number } | null>
  owners: string[]
  ownerTeams: Record<string, string>
}

// Owners come from the live team setup, so renamed teams and owners are always current.
async function currentOwners(): Promise<{ owners: string[]; ownerTeams: Record<string, string> }> {
  const raw = await kv.get('auction:state:v1')
  const state: any = typeof raw === 'string' ? JSON.parse(raw) : raw || {}
  const ownerTeams: Record<string, string> = {}
  for (const team of Object.keys(state.teams || {})) {
    const name = state.owners?.[team]?.name || team
    ownerTeams[name] = team
  }
  return { owners: Object.keys(ownerTeams), ownerTeams }
}

async function getColorAuction(): Promise<ColorAuction> {
  const data = await kv.get(COLOR_AUCTION_KEY)
  const stored: Partial<ColorAuction> = data ? (typeof data === 'string' ? JSON.parse(data) : data) : {}
  return { colors: stored.colors || {}, ...(await currentOwners()) }
}

async function saveColorAuction(data: ColorAuction) {
  await kv.set(COLOR_AUCTION_KEY, JSON.stringify(data))
}

export async function GET() {
  try {
    const data = await getColorAuction()
    return NextResponse.json(data)
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const denied = requireAdmin(req)
  if (denied) return denied
  try {
    const body = await req.json()
    const { action, color, owner, bidAmount } = body

    if (action === 'reset') {
      await saveColorAuction({ colors: {}, ...(await currentOwners()) })
      return NextResponse.json({ success: true })
    }

    if (action === 'bid') {
      if (!color || !owner) {
        return NextResponse.json({ error: 'Color and owner are required' }, { status: 400 })
      }

      const data = await getColorAuction()

      // Check if color is already sold
      if (data.colors[color]) {
        return NextResponse.json({ error: 'Color already sold' }, { status: 400 })
      }

      // Assign color to owner
      data.colors[color] = {
        owner,
        bidAmount: bidAmount || 0,
      }

      await saveColorAuction(data)
      return NextResponse.json({ success: true, data })
    }

    if (action === 'updateOwners') {
      const data = await getColorAuction()
      if (body.owners && Array.isArray(body.owners)) {
        data.owners = body.owners
        await saveColorAuction(data)
        return NextResponse.json({ success: true, data })
      }
      return NextResponse.json({ error: 'Invalid owners data' }, { status: 400 })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
