import React from 'react'

interface MVPData {
  'Player Name': string
  'Team Name': string
  'Player Role': string
  'Matches': string
  'Batting': string
  'Bowling': string
  'Fielding': string
  'Total': string
}

export default function MVPLeaderboard({ data, search }: { data: MVPData[]; search?: string }) {
  const term = (search || '').trim().toLowerCase()
  const sortedData = data
    .filter(player => parseFloat(player.Total) > 0)
    .filter(player => (term ? player['Player Name'].toLowerCase().includes(term) : true))
    .sort((a, b) => parseFloat(b.Total) - parseFloat(a.Total))

  return (
    <div className="overflow-x-auto">
      <h2 className="section-title mb-4">MVP Leaderboard</h2>
      <table className="table-base w-full">
        <thead>
          <tr>
            <th className="p-3 text-left">Rank</th>
            <th className="p-3 text-left">Player</th>
            <th className="p-3 text-left">Team</th>
            <th className="p-3 text-left">Role</th>
            <th className="p-3 text-center">Matches</th>
            <th className="p-3 text-center">Batting</th>
            <th className="p-3 text-center">Bowling</th>
            <th className="p-3 text-center">Fielding</th>
            <th className="p-3 text-center">Total</th>
          </tr>
        </thead>
        <tbody>
          {sortedData.map((player, index) => (
            <tr 
              key={index} 
              className={index < 3 ? 'bg-gold/[0.06]' : ''}
            >
              <td className="p-3 font-semibold">
                <span className={`inline-grid h-7 w-7 place-items-center rounded-md text-xs font-bold ${index === 0 ? 'bg-gold text-ink' : index === 1 ? 'bg-slate-300 text-ink' : index === 2 ? 'bg-amber-700 text-white' : 'text-muted'}`}>{index + 1}</span>
              </td>
              <td className="p-3 font-semibold">{player['Player Name']}</td>
              <td className="p-3 text-muted">{player['Team Name']}</td>
              <td className="p-3 text-muted text-xs">{player['Player Role'] || '-'}</td>
              <td className="p-3 text-center">{player.Matches}</td>
              <td className="p-3 text-center">{parseFloat(player.Batting).toFixed(2)}</td>
              <td className="p-3 text-center">{parseFloat(player.Bowling).toFixed(2)}</td>
              <td className="p-3 text-center">{parseFloat(player.Fielding).toFixed(2)}</td>
              <td className="p-3 text-center font-bold text-gold">{parseFloat(player.Total).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
