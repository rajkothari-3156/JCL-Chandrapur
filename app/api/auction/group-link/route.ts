import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'

export const dynamic = 'force-dynamic'

/** The JCL WhatsApp group's invite link, admins only (it lets anyone join, so it isn't in the code). */
export async function GET(req: Request) {
  const denied = requireAdmin(req)
  if (denied) return denied
  return NextResponse.json({ link: process.env.JCL_GROUP_LINK || null }, { headers: { 'Cache-Control': 'no-store' } })
}
