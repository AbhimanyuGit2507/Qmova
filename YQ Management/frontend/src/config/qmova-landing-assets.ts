export interface IndustryAsset {
  id: 'healthcare' | 'education' | 'salons' | 'restaurants' | 'autoRepair' | 'retailServices';
  title: string;
  description: string;
  ctaLabel: string;
  href: string;
  imageUrl: string;
  imageAlt: string;
}

/**
 * Centralized 6 industry solution images so stock URLs can be swapped
 * with local `/images/industries/*` assets in one place.
 */
export const QMOVALANDING_INDUSTRY_ASSETS: IndustryAsset[] = [
  {
    id: 'healthcare',
    title: 'Clinics & Healthcare',
    description:
      'Custom patient intake for GPs, dentists, diagnostics, and outpatient walk-in check-ins.',
    ctaLabel: 'Explore Healthcare Booking Software',
    href: '/for/clinics',
    imageUrl:
      'https://images.unsplash.com/photo-1631217868264-e5b90bb7e133?auto=format&fit=crop&w=800&q=80',
    imageAlt: 'Modern medical clinic reception and doctor consultation',
  },
  {
    id: 'education',
    title: 'Schools & Institutions',
    description:
      'Admissions bookings, parent-teacher meetings, bursar desks, and high-volume open days.',
    ctaLabel: 'Explore School & Campus Software',
    href: '/for/education',
    imageUrl:
      'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=800&q=80',
    imageAlt: 'School admissions desk and campus orientation',
  },
  {
    id: 'salons',
    title: 'Salons, Barbers & Spas',
    description:
      'Stylist bookings, service add-ons, and door walk-in check-ins with 0% marketplace fees.',
    ctaLabel: 'Explore Salon & Barber Software',
    href: '/for/salons',
    imageUrl:
      'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=800&q=80',
    imageAlt: 'Modern hair salon and barbershop styling chairs',
  },
  {
    id: 'restaurants',
    title: 'Restaurants & Cafes',
    description:
      'Commission-free online table bookings and instant door QR walk-in waitlists without buzzers.',
    ctaLabel: 'Explore Restaurant Software',
    href: '/for/restaurants',
    imageUrl:
      'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=800&q=80',
    imageAlt: 'Warm modern restaurant and cafe dining area',
  },
  {
    id: 'autoRepair',
    title: 'Auto Service & Tech Repair',
    description:
      'Capture vehicle or device details upfront online and speed up morning walk-in drop-offs.',
    ctaLabel: 'Explore Auto & Repair Software',
    href: '/for/repair-shops',
    imageUrl:
      'https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?auto=format&fit=crop&w=800&q=80',
    imageAlt: 'Automotive service bay and repair center',
  },
  {
    id: 'retailServices',
    title: 'Retail & Professional Offices',
    description:
      'Consultation counters, optical fittings, visa desks, and multi-branch customer flow.',
    ctaLabel: 'Explore Retail & Office Software',
    href: '/for/retail',
    imageUrl:
      'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=800&q=80',
    imageAlt: 'Boutique retail consultation and customer service counter',
  },
];

export const LANDING_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const LANDING_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
};
