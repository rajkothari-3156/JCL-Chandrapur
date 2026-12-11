import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { kv } from '@/lib/kv'
import { withCurrentTeamNames } from '@/lib/teamRenames'
import { PRACTICE_DAYS, PRACTICE_ROUNDS, PRACTICE_SLOTS } from '@/lib/season'

const PRACTICE_SCHEDULE_KEY = 'jcl:practice_schedule'
const TEAM_NUMBERS_KEY = 'jcl:team_numbers'

type Match = {
  id: string
  teamA: string
  teamB: string
  date: string
  time: string
  day: string
}

type PracticeSchedule = {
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

async function getPracticeSchedule(): Promise<PracticeSchedule> {
  const data = await kv.get(PRACTICE_SCHEDULE_KEY)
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

async function savePracticeSchedule(data: PracticeSchedule) {
  await kv.set(PRACTICE_SCHEDULE_KEY, JSON.stringify(data))
}

function generateSchedule(groupA: string[], groupB: string[]): Match[] {
  // Group A = team numbers 1-4, Group B = 5-8 (each list sorted by number)
  const byNumber: Record<number, string> = {}
  groupA.forEach((t, i) => (byNumber[i + 1] = t))
  groupB.forEach((t, i) => (byNumber[i + 5] = t))
  const matches: Match[] = []
  PRACTICE_DAYS.forEach((d, dayIdx) => {
    const round = PRACTICE_ROUNDS[dayIdx % PRACTICE_ROUNDS.length]
    round.forEach(([a, b], slotIdx) => {
      const teamA = byNumber[a]
      const teamB = byNumber[b]
      if (!teamA || !teamB) return
      matches.push({ id: `${teamA}-${teamB}-${d.date}`, teamA, teamB, date: d.date, time: PRACTICE_SLOTS[slotIdx], day: d.day })
    })
  })
  return matches
}

export async function GET() {
  try {
    const data = await getPracticeSchedule()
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
      await savePracticeSchedule({ matches: [], teamNumbers: {}, groupA: [], groupB: [] })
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

      // Sort groups by team number to ensure correct mapping
      // Team numbers are already assigned 1-4 for groupA and 5-8 for groupB
      const sortedGroupA = [...groupA].sort((a, b) => numbers[a] - numbers[b])
      const sortedGroupB = [...groupB].sort((a, b) => numbers[a] - numbers[b])

      // Generate matches using sorted groups
      const matches = generateSchedule(sortedGroupA, sortedGroupB)

      const data: PracticeSchedule = {
        matches,
        teamNumbers: numbers,
        groupA,
        groupB,
      }

      await savePracticeSchedule(data)
      return NextResponse.json({ success: true, data })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
