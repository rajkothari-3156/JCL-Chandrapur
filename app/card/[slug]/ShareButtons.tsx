'use client'

import { Download, Share2 } from 'lucide-react'

export default function ShareButtons({ url, image, name, slug }: { url: string; image: string; name: string; slug: string }) {
  const text = `${name} at the JCL 2026 auction! 🏏🔥`
  const share = async () => {
    try {
      const blob = await (await fetch(image)).blob()
      const file = new File([blob], `jcl-2026-${slug}.png`, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], text: `${text}\n${url}` })
      if (navigator.share) return await navigator.share({ title: text, text, url })
    } catch {
      return
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`, '_blank')
  }
  return (
    <div className="grid w-full grid-cols-2 gap-3">
      <button onClick={share} className="flex items-center justify-center gap-2 rounded-lg bg-gold py-3 font-bold text-ink hover:bg-gold-soft">
        <Share2 className="h-5 w-5" /> Share
      </button>
      <a href={image} download={`jcl-2026-${slug}.png`} className="flex items-center justify-center gap-2 rounded-lg border border-line py-3 font-semibold hover:bg-surface-2">
        <Download className="h-5 w-5" /> Download
      </a>
      <a href={`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`} target="_blank" rel="noopener" className="col-span-2 rounded-lg bg-[#25D366] py-3 text-center font-bold text-white hover:opacity-90">
        Send on WhatsApp
      </a>
    </div>
  )
}
