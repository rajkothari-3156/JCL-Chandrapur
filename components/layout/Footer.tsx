import { PresentedBy } from '@/components/TitleSponsor'

export default function Footer() {
  return (
    <footer className="mt-20 border-t border-line print:hidden">
      <div className="container-page flex flex-col items-center justify-between gap-2 py-8 text-sm text-muted sm:flex-row">
        <p>
          <span className="font-display text-lg tracking-display text-fg">JCL 2026</span> · Jain Cricket League, Chandrapur
        </p>
        <PresentedBy size={36} />
        <p>© 2026 JCL Chandrapur. All rights reserved.</p>
      </div>
    </footer>
  )
}
