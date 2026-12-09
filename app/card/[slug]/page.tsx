import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import ShareButtons from './ShareButtons'

export const dynamic = 'force-dynamic'

const origin = () => {
  const h = headers()
  return `${h.get('x-forwarded-proto') || 'https'}://${h.get('x-forwarded-host') || h.get('host')}`
}
const prettyName = (slug: string) => slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')

// `?v=` is a cache-buster: WhatsApp caches link previews per URL, so each sale message uses a fresh one.
const version = (sp?: { v?: string | string[] }) => {
  const v = Array.isArray(sp?.v) ? sp?.v[0] : sp?.v
  return v && /^[\w-]{1,40}$/.test(v) ? `?v=${v}` : ''
}

export async function generateMetadata({ params, searchParams }: { params: { slug: string }; searchParams?: { v?: string | string[] } }): Promise<Metadata> {
  const o = origin()
  const title = `${prettyName(params.slug)} · JCL 2026 Auction`
  const image = `${o}/api/card/${params.slug}${version(searchParams)}`
  return {
    title,
    description: 'JCL 2026 player card — Jain Cricket League, Chandrapur',
    openGraph: { title, images: [{ url: image, width: 1080, height: 1350 }], type: 'website', url: `${o}/card/${params.slug}${version(searchParams)}` },
    twitter: { card: 'summary_large_image', title, images: [image] },
  }
}

export default function CardPage({ params }: { params: { slug: string } }) {
  const o = origin()
  const name = prettyName(params.slug)
  return (
    <main className="min-h-screen bg-ink px-4 py-8 text-fg">
      <div className="mx-auto flex max-w-md flex-col items-center gap-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/card/${params.slug}`} alt={`${name} — JCL 2026 player card`} className="w-full rounded-2xl border border-line shadow-2xl" />
        <ShareButtons url={`${o}/card/${params.slug}`} image={`/api/card/${params.slug}`} name={name} slug={params.slug} />
        <Link href="/cards" className="text-sm text-muted hover:text-fg">
          See every JCL 2026 card →
        </Link>
      </div>
    </main>
  )
}
