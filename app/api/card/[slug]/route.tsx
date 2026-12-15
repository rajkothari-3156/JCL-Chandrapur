import { ImageResponse } from 'next/og'
import { cardData, displayFont, imageDataUrl, photoDataUrl, teamLogoDataUrl } from '@/lib/cardData'

const TITLE_LOGO = '/sponsors/title-jbcc.jpeg'
import { TONE } from '@/lib/playerProfiles'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const W = 1080
const H = 1350

export async function GET(req: Request, { params }: { params: { slug: string } }) {
  const data = await cardData(req, params.slug)
  if (!data) return new Response('Player not found', { status: 404 })
  const { profile: p, status, team, price, verdict } = data
  const [photo, font, logo, sponsor] = await Promise.all([photoDataUrl(p.photoUrl), displayFont(), teamLogoDataUrl(req, team), imageDataUrl(req, TITLE_LOGO)])
  const D = font ? 'Bebas' : 'sans-serif'
  const initials = p.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
  const headline = { sold: 'SOLD!', retained: 'RETAINED', owner: 'OWNER', available: 'UP FOR GRABS' }[status]
  const sub = status === 'sold' ? `TO ${team}` : status === 'retained' ? `BY ${team}` : status === 'owner' ? team : 'PLAYER AUCTION'
  const balls = p.seasons.reduce((a, s) => a + s.balls, 0)
  const sr = balls ? Math.round((100 * p.career.runs) / balls) : 0
  const stats: Array<[string, string | number]> = p.isNew
    ? [['JCL debut', '2026']]
    : [
        ['Matches', p.career.matches],
        ['Runs', p.career.runs],
        ['Strike rate', sr || '-'],
        ['Wickets', p.career.wickets],
        ['Catches', p.career.catches],
      ]
  const accent = verdict ? TONE[verdict.tone] : '#FBBF24'

  // ?format=story → 1080×1920 for Instagram / WhatsApp stories: the same card with a banner above and below.
  const story = new URL(req.url).searchParams.get('format') === 'story'
  const card = (
      <div style={{ width: W, height: H, display: 'flex', flexDirection: 'column', background: 'linear-gradient(160deg, #16223A 0%, #0B1220 45%, #05080f 100%)', color: '#F8FAFC', fontFamily: 'sans-serif', position: 'relative', overflow: 'hidden' }}>
        {/* gold glow + diagonal stripe */}
        <div style={{ position: 'absolute', top: -300, right: -300, width: 900, height: 900, borderRadius: 900, background: 'radial-gradient(circle, rgba(251,191,36,0.35) 0%, rgba(251,191,36,0) 65%)', display: 'flex' }} />
        <div style={{ position: 'absolute', top: 520, left: -200, width: 1600, height: 160, transform: 'rotate(-12deg)', background: 'linear-gradient(90deg, rgba(20,184,166,0) 0%, rgba(20,184,166,0.25) 50%, rgba(20,184,166,0) 100%)', display: 'flex' }} />

        {/* team logo as a faded backdrop */}
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} width={1040} height={1040} style={{ position: 'absolute', top: 150, left: 20, width: 1040, height: 1040, borderRadius: 520, objectFit: 'cover', opacity: 0.13 }} alt="" />
        ) : null}

        {/* header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '56px 64px 0' }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontFamily: D, fontSize: 54, letterSpacing: 2, color: '#FBBF24' }}>JCL 2026</div>
            <div style={{ fontSize: 22, letterSpacing: 6, color: '#A7B4C8', fontWeight: 700 }}>JAIN CRICKET LEAGUE · CHANDRAPUR</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
            {p.serialNumber ? <div style={{ fontFamily: D, fontSize: 48, color: '#A7B4C8' }}>{`#${p.serialNumber}`}</div> : null}
            {sponsor ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '6px 16px 6px 6px', borderRadius: 60, background: '#FFFFFF' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={sponsor} width={84} height={84} style={{ width: 84, height: 84, borderRadius: 42 }} alt="" />
                <div style={{ display: 'flex', flexDirection: 'column', color: '#13274A', fontSize: 17, fontWeight: 700, letterSpacing: 2, lineHeight: 1.15 }}>
                  <div>TITLE</div>
                  <div>SPONSOR</div>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* photo */}
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 36 }}>
          <div style={{ width: 460, height: 460, borderRadius: 40, border: `10px solid ${accent}`, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#1D2B47', boxShadow: `0 0 80px ${accent}88` }}>
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} width={440} height={440} style={{ objectFit: 'cover', width: 440, height: 440 }} alt="" />
            ) : (
              <div style={{ fontFamily: D, fontSize: 220, color: '#FBBF24' }}>{initials}</div>
            )}
          </div>
        </div>

        {/* stamp */}
        <div style={{ position: 'absolute', top: 470, right: 70, transform: 'rotate(-10deg)', display: 'flex', padding: '6px 28px', border: `8px solid ${status === 'sold' ? '#EF4444' : '#14B8A6'}`, borderRadius: 18, fontFamily: D, fontSize: 96, color: status === 'sold' ? '#EF4444' : '#14B8A6', background: 'rgba(11,18,32,0.85)' }}>
          {headline}
        </div>

        {/* name & team */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 34, padding: '0 50px' }}>
          <div style={{ fontFamily: D, fontSize: p.fullName.length > 20 ? 92 : 112, lineHeight: 1, textAlign: 'center' }}>{p.fullName.toUpperCase()}</div>
          <div style={{ fontSize: 28, color: '#A7B4C8', marginTop: 6 }}>{[p.role, p.age ? `${p.age} yrs` : null].filter(Boolean).join('  ·  ')}</div>
          {sub && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 22, marginTop: 14 }}>
              {logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logo} width={96} height={96} style={{ width: 96, height: 96, borderRadius: 20, objectFit: 'cover', border: '3px solid #26344F' }} alt="" />
              ) : null}
              <div style={{ fontFamily: D, fontSize: 64, color: '#5EEAD4', letterSpacing: 2 }}>{sub}</div>
            </div>
          )}
        </div>

        {/* price + verdict */}
        {price !== null && (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 36, marginTop: 10 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
              <div style={{ fontFamily: D, fontSize: 150, color: '#FBBF24', lineHeight: 1 }}>{price.toLocaleString('en-IN')}</div>
              <div style={{ fontFamily: D, fontSize: 48, color: '#FDE68A' }}>PTS</div>
            </div>
            {verdict && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '10px 22px', borderRadius: 18, background: `${accent}26`, border: `3px solid ${accent}` }}>
                <div style={{ fontFamily: D, fontSize: 56, color: accent, lineHeight: 1 }}>{verdict.label}</div>
                <div style={{ fontSize: 22, color: '#A7B4C8' }}>{`AI fair price ${p.fairPrice}`}</div>
              </div>
            )}
          </div>
        )}

        {/* stats */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 18, marginTop: 'auto', padding: '0 50px 34px' }}>
          {stats.map(([k, v]) => (
            <div key={k} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 170, padding: '14px 10px', borderRadius: 20, background: 'rgba(255,255,255,0.06)', border: '2px solid #26344F' }}>
              <div style={{ fontFamily: D, fontSize: 64, lineHeight: 1 }}>{String(v)}</div>
              <div style={{ fontSize: 20, color: '#A7B4C8', letterSpacing: 2, fontWeight: 700 }}>{k.toUpperCase()}</div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', paddingBottom: 30, fontSize: 22, color: '#A7B4C8', letterSpacing: 3 }}>
          {`${p.isNew ? 'FIRST JCL SEASON' : 'JCL CAREER 2023–2025'} · ${new URL(req.url).host}`}
        </div>
      </div>
  )
  const SH = 1920
  const host = new URL(req.url).host

  return new ImageResponse(
    story ? (
      <div style={{ width: W, height: SH, display: 'flex', flexDirection: 'column', background: '#05080f', color: '#F8FAFC', fontFamily: 'sans-serif' }}>
        <div style={{ height: (SH - H) / 2, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(180deg, #0B1220 0%, #16223A 100%)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ width: 22, height: 22, borderRadius: 22, background: '#EF4444', display: 'flex' }} />
            <div style={{ fontFamily: D, fontSize: 64, letterSpacing: 4, color: '#FBBF24' }}>LIVE · JCL 2026 AUCTION</div>
          </div>
        </div>
        {card}
        <div style={{ height: (SH - H) / 2, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(0deg, #0B1220 0%, #16223A 100%)' }}>
          <div style={{ fontFamily: D, fontSize: 52, letterSpacing: 2, color: '#5EEAD4' }}>PREDICT THE PRICES · WIN PRIZES</div>
          <div style={{ fontSize: 30, color: '#A7B4C8', marginTop: 8, letterSpacing: 2 }}>{`${host}/play`}</div>
        </div>
      </div>
    ) : (
      card
    ),
    {
      width: W,
      height: story ? SH : H,
      fonts: font ? [{ name: 'Bebas', data: font, weight: 400, style: 'normal' }] : undefined,
      headers: { 'Cache-Control': 'public, max-age=60, s-maxage=60' },
    }
  )
}
