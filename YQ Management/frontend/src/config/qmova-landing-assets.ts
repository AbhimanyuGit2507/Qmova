export interface IndustryAsset {
  id: 'healthcare' | 'salons' | 'restaurants' | 'events' | 'banks' | 'autoRepair' | 'retailServices';
  title: string;
  description: string;
  href: string;
  imageUrl: string;
  imageAlt: string;
  /** Read only by the retired IndustryHubGrid; remove with it. */
  tag?: string;
  ctaLabel?: string;
}

export const LANDING_HERO_BG = '/images/landing/hero-ambient.jpg';
export const LANDING_CTA_BG = '/images/landing/cta-obsidian.jpg';

/** The seven industries, in the order used everywhere: menu, footer, home, demo form. */
export const QMOVALANDING_INDUSTRY_ASSETS: IndustryAsset[] = [
  {
    id: 'healthcare',
    title: 'Clinics & Healthcare',
    description: 'Booked and walk-in patients in one line, with ticket-only waiting-room screens.',
    href: '/for/clinics',
    imageUrl: '/media/industries/clinics/card.webp',
    imageAlt: 'A clinic reception at dusk',
  },
  {
    id: 'salons',
    title: 'Salons, Barbers & Spas',
    description: 'Your own booking link, stylist choice, deposits, and walk-ins who wait elsewhere.',
    href: '/for/salons',
    imageUrl: '/media/industries/salons/card.webp',
    imageAlt: 'A salon with arched mirrors at dusk',
  },
  {
    id: 'restaurants',
    title: 'Restaurants & Cafes',
    description: 'A walk-in list guests join from the door, and deposits for the tables that matter.',
    href: '/for/restaurants',
    imageUrl: '/media/industries/restaurants/card.webp',
    imageAlt: 'A dining room with pendant lamps at dusk',
  },
  {
    id: 'events',
    title: 'Event Organizers',
    description: 'One QR code per guest for the door, meals, drinks and gift bags, and a live headcount.',
    href: '/for/events',
    imageUrl: '/media/industries/events/card.webp',
    imageAlt: 'A venue foyer at dusk',
  },
  {
    id: 'banks',
    title: 'Banks & Service Counters',
    description: 'The right counter the first time, numbers called aloud, and reports by service.',
    href: '/for/banks',
    imageUrl: '/media/industries/banks/card.webp',
    imageAlt: 'A branch hall at dusk',
  },
  {
    id: 'autoRepair',
    title: 'Auto Service & Tech Repair',
    description: 'Clear job stages, a WhatsApp message at each one, and paid before pick-up.',
    href: '/for/repair-shops',
    imageUrl: '/media/industries/repair-shops/card.webp',
    imageAlt: '',
  },
  {
    id: 'retailServices',
    title: 'Retail & Professional Offices',
    description: 'Customers hold a place on their phone and browse, and collections open on the day.',
    href: '/for/retail',
    imageUrl: '/media/industries/retail/card.webp',
    imageAlt: 'A shop counter at dusk',
  },
];

export const LANDING_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const LANDING_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
};
