'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, Users, Gavel, BarChart3 } from 'lucide-react'

const navItems = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/stats', label: 'Stats', icon: BarChart3 },
  { href: '/registrations', label: 'Players', icon: Users },
  { href: '/auction', label: 'Auction', icon: Gavel },
]

export default function Navbar() {
  const pathname = usePathname()
  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href))

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-ink/85 backdrop-blur-md print:hidden">
      <nav className="container-page flex h-16 items-center justify-between gap-4" aria-label="Main">
        <Link href="/" className="group flex items-center gap-3" aria-label="JCL 2026 home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/jcl-mark.png" alt="" className="h-10 w-10 rounded-lg object-cover ring-1 ring-white/10 transition-transform duration-200 group-hover:-rotate-6" />
          <span className="hidden leading-none sm:block">
            <span className="block font-display text-2xl tracking-display text-fg">JCL 2026</span>
            <span className="block text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">Chandrapur</span>
          </span>
        </Link>

        <ul className="flex items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon
            const active = isActive(item.href)
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-[44px] items-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors duration-200 sm:px-4 ${
                    active ? 'bg-surface-2 text-gold' : 'text-muted hover:bg-surface hover:text-fg'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  <span className="hidden sm:inline">{item.label}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>
    </header>
  )
}
