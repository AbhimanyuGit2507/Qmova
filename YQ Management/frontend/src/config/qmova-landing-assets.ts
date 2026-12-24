export interface IndustryAsset {
  id: 'healthcare' | 'hospitals' | 'salons' | 'restaurants' | 'events' | 'banks' | 'autoRepair' | 'retailServices';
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

/** The eight industries, in the order used everywhere: menu, footer, home, demo form. */
export const QMOVALANDING_INDUSTRY_ASSETS: IndustryAsset[] = [
  {
    id: 'healthcare',
    title: 'Clinics & Healthcare',
    description: 'Booked and walk-in patients in one line, with ticket-only waiting-room screens.',
    href: '/for/clinics',
    imageUrl: '/media/industries/clinics/card.webp',
    imageAlt: 'A doctor with a stethoscope consulting a patient across a clinic desk',
  },
  {
    id: 'hospitals',
    title: 'Hospitals & Day Clinics',
    description: 'Outpatients, pharmacy and day clinics, with a list for every department.',
    href: '/for/hospitals',
    imageUrl: '/media/industries/clinics/scene-2.webp',
    imageAlt: 'Patients checking in with a receptionist at a bright curved desk with a waiting area nearby',
  },
  {
    id: 'salons',
    title: 'Salons, Barbers & Spas',
    description: 'Your own booking link, stylist choice, deposits, and walk-ins who wait elsewhere.',
    href: '/for/salons',
    imageUrl: '/media/industries/salons/card.webp',
    imageAlt: 'A row of emerald leather and chrome barber chairs inside a warm wood-paneled barbershop',
  },
  {
    id: 'restaurants',
    title: 'Restaurants & Cafes',
    description: 'A walk-in list guests join from the door, and deposits for the tables that matter.',
    href: '/for/restaurants',
    imageUrl: '/media/industries/restaurants/card.webp',
    imageAlt: 'An evening cafe and restaurant dining room lit by warm round pendant lamps',
  },
  {
    id: 'events',
    title: 'Event Organizers',
    description: 'One QR code per guest for the door, meals, drinks and gift bags, and a live headcount.',
    href: '/for/events',
    imageUrl: '/media/industries/events/card.webp',
    imageAlt: 'A packed conference auditorium audience lit by warm stage lights beneath glowing ceiling lights',
  },
  {
    id: 'banks',
    title: 'Banks & Service Counters',
    description: 'The right counter the first time, numbers called aloud, and reports by service.',
    href: '/for/banks',
    imageUrl: '/media/industries/banks/card.webp',
    imageAlt: 'A bank advisor in a suit reviewing documents with clients in a branch lounge with service desks behind them',
  },
  {
    id: 'autoRepair',
    title: 'Auto Service & Tech Repair',
    description: 'Clear job stages, a WhatsApp message at each one, and paid before pick-up.',
    href: '/for/repair-shops',
    imageUrl: '/media/industries/repair-shops/card.webp',
    imageAlt: 'A mechanic in coveralls inspecting an open car engine bay inside an auto repair workshop',
  },
  {
    id: 'retailServices',
    title: 'Retail & Professional Offices',
    description: 'Customers hold a place on their phone and browse, and collections open on the day.',
    href: '/for/retail',
    imageUrl: '/media/industries/retail/card.webp',
    imageAlt: 'A warm-lit clothing boutique with hanging racks, pendant lamps, and a customer browsing in the mirror',
  },
];

export const LANDING_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const LANDING_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
};
