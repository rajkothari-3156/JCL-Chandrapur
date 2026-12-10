import './globals.css'
import type { Metadata, Viewport } from 'next'
import { Bebas_Neue, Source_Sans_3 } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'

const display = Bebas_Neue({ subsets: ['latin'], weight: '400', variable: '--font-display', display: 'swap' })
const body = Source_Sans_3({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-body', display: 'swap' })

export const metadata: Metadata = {
  title: 'JCL 2026 | Jain Cricket League Chandrapur',
  description: 'Player statistics, registrations and the live auction for JCL 2026 — Jain Cricket League, Chandrapur.',
}

export const viewport: Viewport = {
  themeColor: '#0B1220',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body className="min-h-screen">
        {children}
        <Analytics />
      </body>
    </html>
  )
}
