import { StepEventType } from '@prisma/client';

/** Visit lifecycle events: realtime + SSE + tenant webhooks (+ WhatsApp). */
export const VISIT_LIFECYCLE_TYPES: ReadonlySet<string> = new Set([
  'VISIT_CREATED',
  'VISIT_UPDATED',
  'VISIT_CALLED',
  'VISIT_STARTED',
  'VISIT_COMPLETED',
  'VISIT_MISSED',
  'VISIT_CANCELLED',
  'VISIT_CHECKED_IN',
  'VISIT_STEP_ACTIVATED',
  'STEP_ACTIVATED',
  'VISIT_STEP_COMPLETED',
  'STEP_COMPLETED',
]);

/**
 * Step-level and queue-level events: realtime + SSE only, so the live
 * trackers stay current without fanning new event types out to webhooks.
 */
export const BROADCAST_ONLY_TYPES: ReadonlySet<string> = new Set([
  ...Object.values(StepEventType),
  'PAYMENT_RECORDED',
  'TOKEN_TRANSFERRED',
  'QUEUE_EMERGENCY_PAUSED',
]);

/** Everything the outbox processor knows how to handle. */
export const HANDLED_OUTBOX_TYPES: ReadonlySet<string> = new Set([
  ...VISIT_LIFECYCLE_TYPES,
  ...BROADCAST_ONLY_TYPES,
  'QUEUE_STATE_CHANGED',
]);
