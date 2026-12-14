import Image from 'next/image'
import type { Metadata } from 'next'
import Navbar from '@/components/layout/Navbar'
import PageHeader from '@/components/layout/PageHeader'
import { SPONSOR_GROUPS, Sponsor, SponsorGroup } from '@/lib/sponsors'

export const metadata: Metadata = {
  title: 'Sponsors · JCL 2026',
  description: 'The businesses and families who make JCL 2026 possible.',
}

const GRID: Record<SponsorGroup['size'], string> = {
  lg: 'grid-cols-1 md:grid-cols-2 max-w-4xl',
  md: 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4',
  sm: 'grid-cols-2 md:grid-cols-4 lg:grid-cols-5',
}
const LOGO_H: Record<SponsorGroup['size'], string> = { lg: 'h-56', md: 'h-36', sm: 'h-28' }

function initials(name: string) {
  return name
    .replace(/[^A-Za-z ]/g, ' ')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')
}

function SponsorTile({ s, size }: { s: Sponsor; size: SponsorGroup['size'] }) {
  return (
    <div className="card flex flex-col overflow-hidden p-0">
      {s.logo ? (
        <div className={`relative ${LOGO_H[size]} bg-white`}>
          <Image src={s.logo} alt={s.name} fill sizes="(min-width: 768px) 25vw, 50vw" className="object-contain p-3" />
        </div>
      ) : (
        <div className={`flex ${LOGO_H[size]} items-center justify-center bg-gradient-to-br from-gold/25 via-surface to-surface`}>
          <span className="font-display text-5xl tracking-display text-gold">{initials(s.name)}</span>
        </div>
      )}
      <div className="border-t border-line px-3 py-2">
        <div className="font-semibold leading-tight text-fg">{s.name}</div>
        {s.detail && <div className="text-xs text-muted">{s.detail}</div>}
      </div>
    </div>
  )
}

export default function SponsorsPage() {
  return (
    <>
      <Navbar />
      <main className="container-page py-10 md:py-14">
        <PageHeader
          eyebrow="JCL 2026"
          title="Our Sponsors"
          subtitle="Five years, one tournament, one family. Thank you to everyone who makes JCL possible."
        />
        <div className="space-y-10">
          {SPONSOR_GROUPS.filter((g) => g.sponsors.length).map((g) => (
            <section key={g.id}>
              <h2 className="mb-4 font-display text-2xl tracking-display text-fg">{g.title}</h2>
              <div className={`grid gap-4 ${GRID[g.size]}`}>
                {g.sponsors.map((s) => (
                  <SponsorTile key={`${s.name}|${s.logo || ''}`} s={s} size={g.size} />
                ))}
              </div>
            </section>
          ))}
        </div>
        <p className="mt-12 text-center text-muted">Want to support JCL 2026? Talk to any committee member.</p>
      </main>
    </>
  )
}
