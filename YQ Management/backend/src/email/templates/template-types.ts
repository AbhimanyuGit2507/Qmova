export interface TenantBrandConfig {
  displayName: string;
  brandColor: string;
  logoUrl?: string;
  replyToEmail?: string;
  footerAddress?: string;
  whiteLabel?: boolean;
}

export interface CalendarEvent {
  summary: string;
  description?: string;
  location?: string;
  startTime: Date;
  endTime: Date;
  organizerName?: string;
  organizerEmail?: string;
}

export interface CompiledEmailOutput {
  subject: string;
  html: string;
  text: string;
  calendarEvent?: CalendarEvent;
  icsContent?: string;
}

/** What an email shows next to its words. */
export interface EmailVisit {
  id: string;
  ticket?: string;
  service?: string;
  staff?: string;
  /** Business and branch. */
  place: string;
  address?: string;
  start?: Date;
  end?: Date;
  timezone?: string;
  link?: string;
  /** Show the stars. */
  askForRating?: boolean;
}
