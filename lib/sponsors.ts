// JCL 2026 sponsors shown on /sponsors.
// To add a logo: put the file in public/sponsors/ and set `logo` to its path.
// Sponsors without a logo show their name until one arrives.
// Never put amounts here — this file is public.

export type Sponsor = {
  name: string
  /** Second line under the name, e.g. the business behind a person. */
  detail?: string
  logo?: string
  /** Small round logo for the auction screens' partner badge, when different from `logo`. */
  badge?: string
}

export type SponsorGroup = {
  id: string
  title: string
  /** Bigger tiles for headline sponsors. */
  size: 'lg' | 'md' | 'sm'
  sponsors: Sponsor[]
}

export const SPONSOR_GROUPS: SponsorGroup[] = [
  {
    id: 'tshirt',
    title: 'T-shirt Sponsor',
    size: 'lg',
    sponsors: [{ name: 'Jain Hospital', logo: '/sponsors/tshirt-jain-hospital.jpeg' }],
  },
  {
    id: 'partners',
    title: 'Official Partners',
    size: 'md',
    sponsors: [
      { name: 'NMCRETE', detail: 'Auction Partner', logo: '/sponsors/auction-partner-nmcrete-full.jpeg', badge: '/sponsors/auction-partner-nmcrete.png' },
      { name: 'Manidhari Industries', detail: 'Media Partner' },
      { name: 'Rajesh Jewellers', detail: 'Entry Gate Partner', logo: '/sponsors/entry-gate-rajesh-jewellers.jpeg' },
      { name: 'Jain Trading Company', detail: 'Water Bottle Partner', logo: '/sponsors/water-bottle-jain-trading.jpeg' },
      { name: 'Kajri', detail: 'Man of the Match Partner' },
    ],
  },
  {
    id: 'supporters',
    title: 'Sponsors',
    size: 'md',
    sponsors: [
      { name: 'Vivek Jain' },
      { name: 'Raj Puglia', detail: 'Raj Construction / Mahaveer Transport Services', logo: '/sponsors/sponsor-raj-construction.jpeg' },
      { name: 'Rishabh Jain' },
      { name: 'Ashish Khajanchi' },
      { name: 'AJ Traders', detail: 'Aniket Jain' },
      { name: 'Shri Anand Nagari Sahakari Bank', detail: 'Chandrapur', logo: '/sponsors/sponsor-anand-nagari-bank.jpeg' },
      { name: 'Chandralok Caterers', detail: 'Caterers · Banquet · Lawn · Decorators', logo: '/sponsors/sponsor-chandralok-caterers.jpeg' },
    ],
  },
  {
    id: 'event',
    title: 'Event Partners',
    size: 'sm',
    sponsors: [
      { name: 'Arihant Furniture', logo: '/sponsors/event-arihant-furniture.jpeg' },
      { name: 'Sumit Jewellers', logo: '/sponsors/event-sumit-jewellers.jpeg' },
      { name: 'Maruti Group & CA Preetam Kochar', detail: 'Cotton Ginning & Pressing · CA firm', logo: '/sponsors/event-maruti-group.jpeg' },
      { name: 'Amit Bhalgat' },
      { name: 'Bhupendra Kochar' },
      { name: 'Jain Farm House', detail: 'Vaibhav Jain' },
      { name: 'Deepak Shashikumar Jain', detail: 'Siddharth Jain' },
      { name: 'Anup Khatod' },
      { name: 'Gautam Kothari' },
    ],
  },
]
