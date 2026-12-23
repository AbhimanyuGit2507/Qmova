import type { BlogPost } from './types';
import choosing from './clinic-queue-management-system';
import crowding from './reduce-waiting-room-crowding';
import queueOrAppointments from './queue-or-appointments-for-clinics';
import tvAndQr from './doctor-waiting-room-tv-display';
import whatsapp from './whatsapp-queue-system-reminders-popia';

export type { BlogPost } from './types';

/**
 * Guides that ship with the website. They are modules, not files read at run
 * time, so they are there even when the backend or its database is not.
 */
export const BLOG_POSTS: BlogPost[] = [choosing, crowding, queueOrAppointments, tvAndQr, whatsapp];
