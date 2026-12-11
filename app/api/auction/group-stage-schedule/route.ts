import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { kv } from '@/lib/kv'
import { withCurrentTeamNames } from '@/lib/teamRenames'
import { GROUP_FIXTURES, MATCH_START, TOURNAMENT_DAYS } from '@/lib/season'

const GROUP_STAGE_SCHEDULE_KEY = 'jcl:group_stage_schedule'
const TEAM_NUMBERS_KEY = 'jcl:team_numbers'

type Match = {
  id: string
  teamA: string
  teamB: string
  date: string
  time: string
  day: string
  matchNumber?: number
}

type GroupStageSchedule = {
  matches: Match[]
  teamNumbers: Record<string, number>
  groupA: string[]
  groupB: string[]
}

function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  return shuffled
}

async function getGroupStageSchedule(): Promise<GroupStageSchedule> {
  const data = await kv.get(GROUP_STAGE_SCHEDULE_KEY)
  if (data) {
    return withCurrentTeamNames(typeof data === 'string' ? JSON.parse(data) : data)
  }
  
  return {
    matches: [],
    teamNumbers: {},
    groupA: [],
    groupB: [],
  }
}

async function saveGroupStageSchedule(data: GroupStageSchedule) {
  await kv.set(GROUP_STAGE_SCHEDULE_KEY, JSON.stringify(data))
}

function generateGroupStageSchedule(groupA: string[], groupB: string[], teamNumbers: Record<string, number>): Match[] {
  const byNumber: Record<number, string> = {}
  Object.entries(teamNumbers).forEach(([name, num]) => (byNumber[num] = name))
  const matches: Match[] = []
  for (const f of GROUP_FIXTURES) {
    const teamA = byNumber[f.a]
    const teamB = byNumber[f.b]
    const d = TOURNAMENT_DAYS[f.dayIndex]
    if (!teamA || !teamB || !d) continue
    matches.push({ id: `${teamA}-${teamB}-m${f.matchNumber}`, teamA, teamB, date: d.date, time: MATCH_START, day: d.day, matchNumber: f.matchNumber })
  }
  return matches
}

export async function GET() {
  try {
    const data = await getGroupStageSchedule()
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
    const { action } = body

    if (action === 'reset') {
      await saveGroupStageSchedule({ matches: [], teamNumbers: {}, groupA: [], groupB: [] })
      return NextResponse.json({ success: true })
    }

    if (action === 'generate') {
      // Get team numbers and groups
      const teamNumbersData = await kv.get(TEAM_NUMBERS_KEY)
      if (!teamNumbersData) {
        return NextResponse.json({ error: 'Team numbers not assigned yet' }, { status: 400 })
      }

      const teamNumbers = await withCurrentTeamNames(typeof teamNumbersData === 'string' ? JSON.parse(teamNumbersData) : teamNumbersData)
      const { groupA, groupB, teamNumbers: numbers } = teamNumbers

      if (!groupA || !groupB || groupA.length !== 4 || groupB.length !== 4) {
        return NextResponse.json({ error: 'Invalid group configuration' }, { status: 400 })
      }

      // Generate matches using fixed master schedule
      const allMatches = generateGroupStageSchedule(groupA, groupB, numbers)

      const data: GroupStageSchedule = {
        matches: allMatches,
        teamNumbers: numbers,
        groupA,
        groupB,
      }

      await saveGroupStageSchedule(data)
      return NextResponse.json({ success: true, data })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
