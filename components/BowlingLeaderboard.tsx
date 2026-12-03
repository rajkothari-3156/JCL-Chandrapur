import React from 'react'

interface BowlingData {
  player_id: string
  name: string
  team_name: string
  total_match: string
  innings: string
  total_wickets: string
  balls: string
  highest_wicket: string
  economy: string
  SR: string
  avg: string
  overs: string
  maidens: string
}

export default function BowlingLeaderboard({ data, search }: { data: BowlingData[]; search?: string }) {
  const term = (search || '').trim().toLowerCase()
  const sortedData = data
    .filter(player => parseInt(player.total_wickets) > 0)
    .filter(player => (term ? player.name.toLowerCase().includes(term) : true))
    .sort((a, b) => parseInt(b.total_wickets) - parseInt(a.total_wickets))

  return (
    <div className="overflow-x-auto">
      <h2 className="section-title mb-4">Bowling Leaderboard</h2>
      <table className="table-base w-full">
        <thead>
          <tr>
            <th className="p-3 text-left">Rank</th>
            <th className="p-3 text-left">Player</th>
            <th className="p-3 text-left">Team</th>
            <th className="p-3 text-center">Mat</th>
            <th className="p-3 text-center">Inns</th>
            <th className="p-3 text-center">Wkts</th>
            <th className="p-3 text-center">Best</th>
            <th className="p-3 text-center">Overs</th>
            <th className="p-3 text-center">Econ</th>
            <th className="p-3 text-center">Avg</th>
            <th className="p-3 text-center">SR</th>
            <th className="p-3 text-center">M</th>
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
              <td className="p-3 text-center">{player.innings}</td>
              <td className="p-3 text-center font-bold text-gold">{player.total_wickets}</td>
              <td className="p-3 text-center">{player.highest_wicket}</td>
              <td className="p-3 text-center">{player.overs}</td>
              <td className="p-3 text-center">{player.economy}</td>
              <td className="p-3 text-center">{player.avg}</td>
              <td className="p-3 text-center">{player.SR}</td>
              <td className="p-3 text-center">{player.maidens}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
