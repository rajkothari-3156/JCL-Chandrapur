'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Navbar from '@/components/layout/Navbar'
import PageHeader from '@/components/layout/PageHeader'

type Item = { name: string; team: string; price: number | null; status: string; slug: string }

export default function CardsPage() {
  const [items, setItems] = useState<Item[] | null>(null)
  useEffect(() => {
    const load = () => fetch('/api/cards', { cache: 'no-store' }).then((r) => r.json()).then((j) => setItems(j.data || [])).catch(() => setItems([]))
    load()
    const id = setInterval(load, 15000)
    return () => clearInterval(id)
  }, [])
  return (
    <>
      <Navbar />
      <main className="container-page py-10 md:py-14">
        <PageHeader eyebrow="JCL 2026 · Auction" title="Player cards" subtitle="Every signing gets a card. Tap one to share it on WhatsApp or Instagram." />
        {!items ? (
          <div className="text-muted">Loading…</div>
        ) : !items.length ? (
          <div className="text-muted">Cards appear here as players are sold.</div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {items.map((it) => (
              <Link key={it.slug} href={`/card/${it.slug}`} className="group">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/card/${it.slug}`} alt={it.name} loading="lazy" className="w-full rounded-xl border border-line transition group-hover:scale-[1.02] group-hover:border-gold" />
              </Link>
            ))}
          </div>
        )}
      </main>
    </>
  )
}
