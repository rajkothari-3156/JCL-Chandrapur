import { teamInitials, teamLogo } from '@/lib/teams'

/** Team logo, or the team's initials when there is no logo file yet. */
export default function TeamLogo({ name, size = 20, className = '' }: { name: string; size?: number; className?: string }) {
  const logo = teamLogo(name)
  const style = { width: size, height: size, fontSize: Math.max(8, Math.round(size * 0.4)) }
  return logo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={logo} alt="" style={style} className={`inline-block shrink-0 rounded-md object-cover align-middle ${className}`} />
  ) : (
    <span style={style} className={`inline-flex shrink-0 items-center justify-center rounded-md bg-surface-2 font-bold text-muted align-middle ${className}`}>
      {teamInitials(name)}
    </span>
  )
}
