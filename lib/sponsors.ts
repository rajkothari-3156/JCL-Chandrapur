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

/** A sponsor type with its own block on /sponsors. */
const one = (id: string, title: string, sponsor: Sponsor): SponsorGroup => ({ id, title, size: 'lg', sponsors: [sponsor] })

export const SPONSOR_GROUPS: SponsorGroup[] = [
  one('title', 'Title Sponsor', { name: 'Jain Brothers Cricket Club', detail: 'JBCC · JCL Season 4', logo: '/sponsors/title-jbcc.jpeg' }),
  {
    id: 'food',
    title: 'Food Sponsor',
    size: 'lg',
    sponsors: [
      { name: 'Shri Anand Nagari Bank Parivar', detail: 'Chandrapur', logo: '/sponsors/food-anand-nagari-bank.jpeg' },
      { name: 'Shri Anand Nagari Sahakari Bank Ltd.', detail: 'Chandrapur', logo: '/sponsors/food-anand-nagari-bank-ad.jpeg' },
    ],
  },
  one('tshirt', 'T-shirt Sponsor', { name: 'Jain Hospital', logo: '/sponsors/tshirt-jain-hospital.jpeg' }),
  one('awards', 'Awards Sponsor', { name: 'Shri Satpalji Jain VivekKumar Jain' }),
  one('auction', 'Auction Partner', { name: 'NMCRETE', logo: '/sponsors/auction-partner-nmcrete-full.jpeg', badge: '/sponsors/auction-partner-nmcrete.png' }),
  one('media', 'Media Partner', { name: 'Manidhari Industries', logo: '/sponsors/media-manidhari-industries.jpeg' }),
  one('gate', 'Entry Gate Partner', { name: 'Rajesh Jewellers', logo: '/sponsors/entry-gate-rajesh-jewellers.jpeg' }),
  one('water', 'Water Bottle Partner', { name: 'Jain Trading Company', logo: '/sponsors/water-bottle-jain-trading.jpeg' }),
  one('motm', 'Man of the Match Partner', { name: 'BpB Jewellers', detail: "Banthia's · Diamond · Gold · Silver", logo: '/sponsors/co-sponsor-bpb.png' }),
  one('medical', 'Medical Kit Sponsor', { name: 'Shri Shyam Babu Puglia' }),
  one('presentation', 'Presentation Sponsor', { name: 'Shri Rahul Babu Puglia' }),
  one('toss', 'Toss Sponsor', { name: 'Raj Puglia', detail: 'Raj Construction / Mahaveer Transport Services', logo: '/sponsors/sponsor-raj-construction.jpeg' }),
  one('turf', 'Turf Sponsor', { name: 'Praful Traders', detail: 'A Complete Building Solution', logo: '/sponsors/turf-praful-traders.jpeg' }),
  {
    id: 'event',
    title: 'Event Partners',
    size: 'sm',
    sponsors: [
      { name: 'Arihant Furniture', logo: '/sponsors/event-arihant-furniture.jpeg' },
      { name: 'Sumit Jewellers', logo: '/sponsors/event-sumit-jewellers.jpeg' },
      { name: 'Maruti Group & CA Preetam Kochar', detail: 'Cotton Ginning & Pressing · CA firm', logo: '/sponsors/event-maruti-group.jpeg' },
      { name: 'Shri Aniketji Jain', detail: 'AJ Traders', logo: '/sponsors/event-aj-traders.jpeg' },
      { name: 'Rishabh Jain', detail: 'Parshwanath Petroleum, Chandrapur', logo: '/sponsors/event-parshwanath-petroleum.jpeg' },
      { name: 'Shri Ashishji Khajanchi', detail: 'Om Traders · HP Petroleum', logo: '/sponsors/event-om-traders-hp.jpeg' },
      { name: 'Shri Amitji Bhalgat', detail: 'Ratanchand Dhanraj', logo: '/sponsors/event-ratanchand-dhanraj.jpeg' },
      { name: 'Shri Bhupendraji Kochar' },
      { name: 'Jain Farm House', detail: 'Lohara Jungle Farm & Lawn · Vaibhav Jain', logo: '/sponsors/event-jain-farm-house-lohara.jpeg' },
      { name: 'Shri Deepakji Shashikumarji Jain', detail: 'Siddharth Jain' },
      { name: 'Anup Khatod', detail: 'Anup Sales · AT Gold', logo: '/sponsors/event-anup-sales-at-gold.jpeg' },
      { name: 'Shri Gautamji Kothari', detail: 'Bharatiya Jain Sanghatana · Vidarbh President', logo: '/sponsors/event-bjs-gautam-kothari.jpeg' },
      { name: 'New Young Restaurant', detail: 'Since 1974', logo: '/sponsors/event-new-young-restaurant-v2.jpeg' },
      { name: 'Kalptree', logo: '/sponsors/event-kalptree.png' },
      { name: 'Prasang Garden Nursery', detail: 'Rohit Puglia', logo: '/sponsors/event-prasang-garden-nursery.jpeg' },
      { name: 'Chandralok Caterers', detail: 'Caterers · Banquet · Lawn · Decorators', logo: '/sponsors/event-chandralok-caterers-v2.jpeg' },
    ],
  },
]
