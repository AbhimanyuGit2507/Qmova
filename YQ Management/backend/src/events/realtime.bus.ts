import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DomainEvents, RealtimeBroadcastEvent } from './domain-events';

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

  broadcastVisitUpdate(visitId: string, event: string, payload: unknown) {
    this.events.emit(
      DomainEvents.RealtimeVisit,
      new RealtimeBroadcastEvent(visitId, event, payload),
    );
  }
}
