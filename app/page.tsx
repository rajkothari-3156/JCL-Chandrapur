import Link from 'next/link'
import { Users, Gavel, BarChart3, ArrowRight, Trophy, CalendarDays } from 'lucide-react'
import Navbar from '@/components/layout/Navbar'
import { PresentedBy } from '@/components/TitleSponsor'
import Footer from '@/components/layout/Footer'

const REGISTER_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSduJMBHaKOGQPCUtZKvnyHEVzBUFmYklrSDqXMOuCHHrrRYgA/viewform'

const features = [
  {
    title: 'Player Stats',
    description: 'Batting, bowling, fielding and MVP leaderboards from every JCL season.',
    icon: BarChart3,
    href: '/stats',
    tags: ['2023 – 2025', 'Leaderboards', 'MVP'],
  },
  {
    title: 'Players',
    description: 'Everyone registered for JCL 2026, with photos, playing styles and past form.',
    icon: Users,
    href: '/registrations',
    tags: ['Profiles', 'Playing styles', 'Past seasons'],
  },
  {
    title: 'Auction',
    description: 'The live JCL 2026 player auction — teams, budgets and every pick as it happens.',
    icon: Gavel,
    href: '/auction',
    tags: ['Live picks', 'Team budgets', 'Squads'],
  },
]

const quickStats = [
  { label: 'Seasons played', value: '3', icon: CalendarDays },
  { label: 'Auction teams', value: '8', icon: Gavel },
  { label: 'Edition', value: '4th', icon: Trophy },
]

export default function Home() {
  return (
    <>
      <Navbar />
      <main>
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-line">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute -right-24 top-10 h-72 w-72 rotate-12 rounded-3xl border-[24px] border-gold/10" />
            <div className="absolute -left-16 bottom-0 h-56 w-56 -rotate-6 rounded-3xl bg-brand/10" />
          </div>
          <div className="container-page relative flex flex-col-reverse items-center gap-6 py-16 md:flex-row md:justify-between md:py-24">
            <div className="w-full">
            <span className="eyebrow">Jain Cricket League · Chandrapur</span>
            <h1 className="mt-6 font-display text-7xl leading-[0.9] tracking-display text-fg sm:text-8xl md:text-[10rem]">
              JCL <span className="text-gold">2026</span>
            </h1>
            <PresentedBy className="mt-5" size={52} />
            <p className="mt-6 max-w-2xl text-lg text-muted md:text-xl">
              Registrations are open. Track every player, relive past seasons, and follow the auction live.
            </p>
            <div className="mt-10 flex flex-wrap gap-3">
              <a href={REGISTER_URL} target="_blank" rel="noreferrer" className="btn-primary px-6 py-3 text-base">
                Register for JCL 2026
                <ArrowRight className="h-5 w-5" aria-hidden />
              </a>
              <Link href="/registrations" className="btn-secondary px-6 py-3 text-base">
                See registered players
              </Link>
            </div>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/jcl-logo.jpg"
              alt="JCL — Jain Cricket League"
              className="w-64 shrink-0 mix-blend-screen sm:w-80 md:w-[26rem] [mask-image:radial-gradient(ellipse_at_center,#000_58%,transparent_74%)]"
            />
          </div>
        </section>

        {/* Quick stats strip */}
        <section className="border-b border-line bg-surface/60">
          <div className="container-page grid grid-cols-3 divide-x divide-line">
            {quickStats.map((s) => {
              const Icon = s.icon
              return (
                <div key={s.label} className="flex flex-col items-center gap-1 py-6 text-center sm:flex-row sm:justify-center sm:gap-4">
                  <Icon className="h-6 w-6 text-brand" aria-hidden />
                  <div>
                    <div className="font-display text-4xl leading-none tracking-display text-fg">{s.value}</div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted">{s.label}</div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* Features */}
        <section className="container-page py-16">
          <h2 className="section-title mb-8">Explore</h2>
          <div className="grid gap-5 md:grid-cols-3">
            {features.map((f) => {
              const Icon = f.icon
              return (
                <Link
                  key={f.href}
                  href={f.href}
                  className="group card flex flex-col transition-colors duration-200 hover:border-brand/60 hover:bg-surface-2"
                >
                  <span className="mb-5 grid h-12 w-12 place-items-center rounded-xl bg-brand/15 text-brand">
                    <Icon className="h-6 w-6" aria-hidden />
                  </span>
                  <h3 className="font-display text-3xl tracking-display text-fg">{f.title}</h3>
                  <p className="mt-2 flex-1 text-muted">{f.description}</p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    {f.tags.map((t) => (
                      <span key={t} className="chip">{t}</span>
                    ))}
                  </div>
                  <span className="mt-6 inline-flex items-center gap-1 font-semibold text-gold">
                    Open
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden />
                  </span>
                </Link>
              )
            })}
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
