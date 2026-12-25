// What the LED wall at the ground shows. Set on /match, shown by /match/wall.
export const WALL_MODES = ['live', 'banners', 'fantasy'] as const
export type WallMode = (typeof WALL_MODES)[number]
/** `video` is a YouTube video id. `reload` goes up by one each time the wall should load the video afresh. */
export type Wall = { mode: WallMode; video: string; reload: number }
export const EMPTY_WALL: Wall = { mode: 'banners', video: '', reload: 0 }

/** The video id from any YouTube link (watch, live, share, studio, embed) or a bare id; '' if there isn't one. */
export function youtubeId(input: string): string {
  const s = input.trim()
  if (/^[\w-]{11}$/.test(s)) return s
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`)
    const host = u.hostname.toLowerCase()
    const at = u.pathname.split('/').filter(Boolean)
    const id = host === 'youtu.be' ? at[0]
      : !/(^|\.)youtube(-nocookie)?\.com$/.test(host) ? ''
      : u.searchParams.get('v') || (['live', 'embed', 'shorts', 'video'].includes(at[0]) ? at[1] : '')
    return id && /^[\w-]{11}$/.test(id) ? id : ''
  } catch {
    return ''
  }
}
