export interface UrgencyLevel {
  /** Stored as the visit's priority: higher is seen sooner. */
  priority: number;
  label: string;
}

/** The four colours South African clinics sort patients by. */
export const HEALTH_URGENCY: UrgencyLevel[] = [
  { priority: 0, label: 'Routine' },
  { priority: 100, label: 'Urgent' },
  { priority: 500, label: 'Very urgent' },
  { priority: 1000, label: 'Emergency' },
];

/** Everyone else needs one answer: do they go first? */
export const URGENT_PRIORITY = 100;
