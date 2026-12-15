import Image from 'next/image'
import type { Metadata } from 'next'
import Navbar from '@/components/layout/Navbar'
import PageHeader from '@/components/layout/PageHeader'
import { SPONSOR_GROUPS, Sponsor, SponsorGroup } from '@/lib/sponsors'
import { TITLE_SPONSOR } from '@/components/TitleSponsor'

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
    // skip honorifics, and 'Vivekji' counts as Vivek
    .filter((w) => w && !/^(shri|smt|babu|ji)$/i.test(w))
    .map((w) => w.replace(/ji$/i, ''))
    .filter((w) => w)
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

/** Groups consecutive one-sponsor types together so they sit side by side. */
function runs(groups: SponsorGroup[]) {
  const out: SponsorGroup[][] = []
  for (const g of groups) {
    const last = out[out.length - 1]
    if (g.sponsors.length === 1 && last && last[0].sponsors.length === 1) last.push(g)
    else out.push([g])
  }
  return out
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
        {TITLE_SPONSOR && (
          <section className="mb-12 flex flex-col items-center gap-6 rounded-2xl border border-gold/40 bg-gradient-to-br from-gold/15 via-surface to-surface p-6 text-center sm:flex-row sm:text-left md:p-8">
            {TITLE_SPONSOR.logo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={TITLE_SPONSOR.logo} alt={TITLE_SPONSOR.name} className="h-44 w-44 shrink-0 rounded-full bg-white object-contain shadow-xl md:h-52 md:w-52" />
            )}
            <div>
              <div className="eyebrow">Title Sponsor · JCL Season 4</div>
              <h2 className="mt-3 font-display text-4xl tracking-display text-fg md:text-6xl">{TITLE_SPONSOR.name}</h2>
              <p className="mt-2 text-muted">JCL 2026 is presented by JBCC.</p>
            </div>
          </section>
        )}
        <div className="space-y-10">
          {runs(SPONSOR_GROUPS.filter((g) => g.sponsors.length && g.id !== 'title')).map((run) =>
            run.length > 1 || run[0].sponsors.length === 1 ? (
              // Sponsor types with one sponsor each: their own block, side by side
              <div key={run[0].id} className="grid gap-x-6 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
                {run.map((g) => (
                  <section key={g.id}>
                    <h2 className="mb-4 font-display text-2xl tracking-display text-fg">{g.title}</h2>
                    <SponsorTile s={g.sponsors[0]} size="lg" />
                  </section>
                ))}
              </div>
            ) : (
              <section key={run[0].id}>
                <h2 className="mb-4 font-display text-2xl tracking-display text-fg">{run[0].title}</h2>
                <div className={`grid gap-4 ${GRID[run[0].size]}`}>
                  {run[0].sponsors.map((s) => (
                    <SponsorTile key={`${s.name}|${s.logo || ''}`} s={s} size={run[0].size} />
                  ))}
                </div>
              </section>
            ),
          )}
        </div>
        <p className="mt-12 text-center text-muted">Want to support JCL 2026? Talk to any committee member.</p>
      </main>
    </>
  )
}
