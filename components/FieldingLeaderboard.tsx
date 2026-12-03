import React from 'react'

interface FieldingData {
  player_id: string
  name: string
  team_name: string
  total_match: string
  catches: string
  caught_behind: string
  run_outs: string
  stumpings: string
  total_dismissal: string
}

export default function FieldingLeaderboard({ data, search }: { data: FieldingData[]; search?: string }) {
  const term = (search || '').trim().toLowerCase()
  const sortedData = data
    .filter(player => parseInt(player.total_dismissal) > 0)
    .filter(player => (term ? player.name.toLowerCase().includes(term) : true))
    .sort((a, b) => parseInt(b.total_dismissal) - parseInt(a.total_dismissal))

  return (
    <div className="overflow-x-auto">
      <h2 className="section-title mb-4">Fielding Leaderboard</h2>
      <table className="table-base w-full">
        <thead>
          <tr>
            <th className="p-3 text-left">Rank</th>
            <th className="p-3 text-left">Player</th>
            <th className="p-3 text-left">Team</th>
            <th className="p-3 text-center">Matches</th>
            <th className="p-3 text-center">Catches</th>
            <th className="p-3 text-center">Caught Behind</th>
            <th className="p-3 text-center">Run Outs</th>
            <th className="p-3 text-center">Stumpings</th>
            <th className="p-3 text-center">Total</th>
          </tr>
        </thead>
        <tbody>
          {sortedData.map((player, index) => (
            <tr 
              key={player.player_id} 
              className={index < 3 ? 'bg-gold/[0.06]' : ''}
            >
              <td className="p-3 font-semibold">
                <span className={`inline-grid h-7 w-7 place-items-center rounded-md text-xs font-bold ${index === 0 ? 'bg-gold text-ink' : index === 1 ? 'bg-slate-300 text-ink' : index === 2 ? 'bg-amber-700 text-white' : 'text-muted'}`}>{index + 1}</span>
              </td>
              <td className="p-3 font-semibold">{player.name}</td>
              <td className="p-3 text-muted">{player.team_name}</td>
              <td className="p-3 text-center">{player.total_match}</td>
              <td className="p-3 text-center">{player.catches}</td>
              <td className="p-3 text-center">{player.caught_behind}</td>
              <td className="p-3 text-center">{player.run_outs}</td>
              <td className="p-3 text-center">{player.stumpings}</td>
              <td className="p-3 text-center font-bold text-gold">{player.total_dismissal}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
