import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  AccessChangedEvent,
  DomainEvents,
  RealtimeBroadcastEvent,
  VisitPaidEvent,
  VisitRatedEvent,
  WaitTooLongEvent,
} from './domain-events';

/**
 * Producer-side handle for websocket broadcasts. Same call shape as the
 * QueueGateway methods it replaces, but it only emits an event, so callers
 * do not have to import (or circularly depend on) the queue module.
 * Delivery is synchronous to the gateway listener, so ordering is unchanged.
 */
@Injectable()
export class RealtimeBus {
  constructor(private readonly events: EventEmitter2) {}

  broadcastQueueUpdate(queueId: string, event: string, payload: unknown) {
    this.events.emit(
      DomainEvents.RealtimeQueue,
      new RealtimeBroadcastEvent(queueId, event, payload),
    );
  }

  broadcastTenantUpdate(tenantId: string, event: string, payload: unknown) {
    this.events.emit(
      DomainEvents.RealtimeTenant,
      new RealtimeBroadcastEvent(tenantId, event, payload),
    );
  }

  /** Waits for the listeners, so the answer to the desk shows the closed visit. */
  async visitPaid(visitId: string, tenantId: string, staffId?: string) {
    await this.events.emitAsync(
      DomainEvents.VisitPaid,
      new VisitPaidEvent(visitId, tenantId, staffId),
    );
  }

  /** A customer rated their visit. */
  visitRated(tenantId: string, visitId: string) {
    this.events.emit(
      DomainEvents.VisitRated,
      new VisitRatedEvent(tenantId, visitId),
    );
  }

  waitTooLong(event: WaitTooLongEvent) {
    this.events.emit(DomainEvents.WaitTooLong, event);
  }

  /** Open screens of these people drop their live updates and start over. */
  accessChanged(...people: (string | null | undefined)[]) {
    this.events.emit(
      DomainEvents.AccessChanged,
      new AccessChangedEvent(people.filter((id): id is string => !!id)),
    );
  }

  broadcastVisitUpdate(visitId: string, event: string, payload: unknown) {
    this.events.emit(
      DomainEvents.RealtimeVisit,
      new RealtimeBroadcastEvent(visitId, event, payload),
    );
  }
}
