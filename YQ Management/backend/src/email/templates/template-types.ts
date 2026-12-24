export interface TenantBrandConfig {
  displayName: string;
  brandColor?: string;
  accentColor?: string;
  logoUrl?: string;
  replyToEmail?: string;
  footerAddress?: string;
  googleReviewUrl?: string;
  portalUrl?: string;
  whiteLabel?: boolean;
}

export interface CompiledEmailOutput {
  subject: string;
  html: string;
  text: string;
  calendarEvent?: {
    summary: string;
    description?: string;
    location?: string;
    startTime: Date;
    endTime: Date;
    organizerName?: string;
    organizerEmail?: string;
  };
  icsContent?: string;
}

export interface AppointmentEmailData {
  appointmentId: string;
  customerName: string;
  serviceName: string;
  staffName?: string;
  locationName: string;
  locationAddress?: string;
  googleMapsUrl?: string;
  scheduledStart: Date;
  scheduledEnd: Date;
  timezone?: string;
  priceFormatted?: string;
  bookingRef?: string;
  prepInstructions?: string[];
  manageBookingUrl?: string;
  rescheduleUrl?: string;
  cancelUrl?: string;
  customNotes?: string;
}

export interface TicketIntakeEmailData {
  ticketId: string;
  displayId: string;
  customerName: string;
  serviceName: string;
  locationName: string;
  queuePosition: number;
  estimatedWaitMinutes: number;
  trackingUrl: string;
  qrCodeDataUrl?: string;
  journeyStages?: Array<{
    name: string;
    isCurrent: boolean;
    isCompleted: boolean;
  }>;
  serviceDeskName?: string;
}

export interface AppointmentReminderEmailData {
  appointmentId: string;
  customerName: string;
  serviceName: string;
  staffName?: string;
  locationName: string;
  locationAddress?: string;
  googleMapsUrl?: string;
  scheduledStart: Date;
  scheduledEnd: Date;
  timezone?: string;
  hoursUntil: number;
  confirmUrl?: string;
  rescheduleUrl?: string;
  cancelUrl?: string;
  checkInInstructions?: string;
}

export interface VisitFeedbackEmailData {
  ticketId?: string;
  appointmentId?: string;
  customerName: string;
  serviceName: string;
  locationName: string;
  staffName?: string;
  ratingBaseUrl: string;
  googleReviewUrl?: string;
  detailedFeedbackUrl?: string;
  visitDate: Date;
}

export interface ScheduleDelayEmailData {
  appointmentId?: string;
  ticketId?: string;
  displayId?: string;
  customerName: string;
  serviceName: string;
  staffName?: string;
  originalTime: Date;
  revisedEstimatedTime: Date;
  timezone?: string;
  delayMinutes: number;
  reason?: string;
  trackingUrl?: string;
  rescheduleUrl?: string;
}
