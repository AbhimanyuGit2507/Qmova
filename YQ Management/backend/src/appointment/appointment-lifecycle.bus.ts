import { Injectable, Logger, Module } from '@nestjs/common';

/**
 * Minimal in-process hook list for appointment lifecycle changes. Producers
 * (AppointmentService) emit; integrations (Google Calendar, later others)
 * register a listener and never get imported by the appointment module.
 *
 * Delivery is fire-and-forget: a slow or failing listener can never delay or
 * fail the booking. Listeners are expected to hand real work to a queue.
 *
 * Shaped like an event emitter on purpose, so it can be swapped for
 * @nestjs/event-emitter (not installed today) without touching callers.
 */

export type AppointmentLifecycleType = 'created' | 'updated' | 'deleted';

export interface AppointmentLifecycleEvent {
  type: AppointmentLifecycleType;
  tenantId: string;
  appointmentId: string;
  locationId: string | null;
  /**
   * Calendar link of the row as it was, needed to clean up after a hard
   * delete (the row is gone by the time a listener runs).
   */
  googleEventId?: string | null;
  googleEventCalendarId?: string | null;
}

export interface AppointmentLifecycleListener {
  onAppointmentLifecycle(
    event: AppointmentLifecycleEvent,
  ): Promise<void> | void;
}

@Injectable()
export class AppointmentLifecycleBus {
  private readonly logger = new Logger(AppointmentLifecycleBus.name);
  private readonly listeners: AppointmentLifecycleListener[] = [];

  register(listener: AppointmentLifecycleListener): void {
    if (!this.listeners.includes(listener)) this.listeners.push(listener);
  }

  /** Never throws and never blocks the caller. */
  emit(event: AppointmentLifecycleEvent): void {
    for (const listener of this.listeners) {
      void Promise.resolve()
        .then(() => listener.onAppointmentLifecycle(event))
        .catch((err) =>
          this.logger.error(
            `Lifecycle listener failed for ${event.type} ${event.appointmentId}: ${
              err instanceof Error ? err.message : err
            }`,
          ),
        );
    }
  }
}

@Module({
  providers: [AppointmentLifecycleBus],
  exports: [AppointmentLifecycleBus],
})
export class AppointmentLifecycleModule {}
