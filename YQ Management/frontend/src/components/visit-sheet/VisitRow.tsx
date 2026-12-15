import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Calendar, CheckCircle2, Clock, Megaphone, Play, Users } from 'lucide-react';
import { Badge, Button, StatusBadge } from '@/components/ui';
import { cn } from '@/lib/utils';
import { getStatusMeta, TONE_CLASSES } from '@/lib/visit-status';
import type { VisitActionsController } from './useVisitActions';
import {
  formatAppointmentDate,
  formatAppointmentTime,
  getStepProgression,
  getTicketLabel,
  getTriageBadge,
  getVisitName,
  getVisitPayChip,
  isAppointmentVisit,
  type VisitTimeEstimates,
} from './helpers';

/** Customer "running late" heads-up, shown until the visit is called (max 6h old). */
function getRunningLate(v: AnyFixMe): { minutes: number; at: string } | null {
  const rl = v?.metadata?.runningLate;
  if (!rl || typeof rl.minutes !== 'number' || typeof rl.at !== 'string') return null;
  if (!['SCHEDULED', 'CREATED', 'CHECKED_IN', 'WAITING'].includes(v?.currentState)) return null;
  const age = Date.now() - new Date(rl.at).getTime();
  return Number.isFinite(age) && age < 6 * 3600_000 ? rl : null;
}

export interface VisitRowProps {
  visit: AnyFixMe;
  selected: boolean;
  onSelect: (visit: AnyFixMe) => void;
  controller: VisitActionsController;
  /** 1-based place in the list (active rows only). */
  position?: number;
  peopleBefore?: number;
  estimates?: VisitTimeEstimates;
  /** Current time (ms), ticked by the page so waiting times stay live. */
  now: number;
  /** Minutes of waiting after which a row is flagged Delayed. */
  delayThresholdMins?: number;
  walkInLabel?: string;
  /** Quieter finished-visit row. */
  variant?: 'active' | 'completed';
}

/**
 * One list item for walk-ins and appointments alike: same layout, same badges,
 * same actions. The only differences are data (slot time vs waiting time).
 */
export function VisitRow({
  visit: v,
  selected,
  onSelect,
  controller,
  position,
  peopleBefore = 0,
  estimates,
  now,
  delayThresholdMins = 15,
  walkInLabel = 'Walk-in',
  variant = 'active',
}: VisitRowProps) {
  const isAppt = isAppointmentVisit(v);
  const name = getVisitName(v, walkInLabel);
  const ticket = v.ticketNumber || v.displayId || getTicketLabel(v);
  const select = () => onSelect(v);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      select();
    }
  };

  // ── Finished visit ──
  if (variant === 'completed') {
    const compTime = v.completedAt || v.updatedAt || v.serviceEnd || v.createdAt;
    return (
      <motion.div
        layout
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 0.7, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.2 }}
        data-testid={`completed-card-${v.id}`}
        role="button"
        tabIndex={0}
        aria-pressed={selected}
        onClick={select}
        onKeyDown={onKey}
        className={cn(
          'group relative flex cursor-pointer flex-col gap-1.5 overflow-hidden rounded-xl border bg-surface-container p-3.5 transition-all hover:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none',
          selected ? 'border-outline ring-1 ring-outline/50' : 'border-border',
        )}
      >
        <span className="absolute inset-y-0 left-0 w-1 bg-outline" />
        <div className="flex items-center justify-between gap-2 pl-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-on-surface-variant">{name}</h3>
            <span className="rounded bg-surface-container-high px-1.5 py-0.5 font-mono text-[10px] font-medium text-on-surface-variant">
              {ticket}
            </span>
            <StatusBadge status="COMPLETED" size="sm" />
          </div>
          {compTime && (
            <span className="shrink-0 font-mono text-[11px] text-on-surface-variant">
              {formatAppointmentTime(compTime)}
            </span>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 pl-1.5 text-xs text-on-surface-variant">
          <span className="flex min-w-0 items-center gap-2 truncate">
            <span className="truncate">{v.service?.name || 'General Service'}</span>
            {v.counter && <span className="text-[11px]">· Counter {v.counter.number || v.counter.name}</span>}
          </span>
          <span className="text-[11px] transition-colors group-hover:text-on-surface">View details →</span>
        </div>
      </motion.div>
    );
  }

  // ── Active visit ──
  const isUpcoming = v.currentState === 'SCHEDULED' && !v.checkInTime;
  const arrival =
    v.waitingStart ||
    v.checkInTime ||
    v.checkedInAt ||
    v.actualArrival ||
    v.arrivalTime ||
    (!isAppt ? v.createdAt : null);
  const slotMs = v.scheduledTime ? new Date(v.scheduledTime).getTime() : null;
  const waitMs = arrival
    ? Math.max(0, now - new Date(arrival).getTime())
    : isAppt && slotMs && now > slotMs
      ? Math.max(0, now - slotMs)
      : 0;
  const waitMins = Math.floor(waitMs / 60000);
  const maxOverdueMins = v.service?.maxOverdueMinutes ?? 60;
  const isStale = !isUpcoming && !!arrival && waitMins > 1440;
  const isOverdue = !isUpcoming && maxOverdueMins > 0 && waitMins >= maxOverdueMins && !isStale;
  const isDelayed = !isUpcoming && waitMins > delayThresholdMins && !isOverdue && !isStale;
  const isUrgent = isOverdue || isDelayed;
  const minsUntil = slotMs ? Math.round((slotMs - now) / 60000) : null;
  const slotLabel = formatAppointmentTime(v.scheduledTime || v.appointment?.scheduledTime);
  const dateLabel = formatAppointmentDate(v.scheduledTime || v.appointment?.scheduledTime || v.createdAt);

  const triage = getTriageBadge(v);
  const runningLate = getRunningLate(v);
  const payChip = getVisitPayChip(v);
  const meta = getStatusMeta(v.currentState);
  const accent = isStale
    ? TONE_CLASSES.neutral.dot
    : isUrgent
      ? TONE_CLASSES.danger.dot
      : isUpcoming
        ? 'bg-info/60'
        : TONE_CLASSES[meta.tone === 'neutral' ? 'info' : meta.tone].dot;

  const prog = getStepProgression(v);
  const stepActive = Boolean(prog.current && ['ACTIVE', 'IN_PROGRESS'].includes(prog.current.status));
  const inSvc =
    !['SCHEDULED', 'CREATED', 'CANCELLED', 'NO_SHOW', 'COMPLETED'].includes(v.currentState) &&
    (v.currentState === 'IN_SERVICE' || v.currentState === 'SERVING' || stepActive);

  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.98, y: 8 }}
      animate={{ opacity: isUpcoming ? 0.85 : 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98, y: -8 }}
      transition={{ duration: 0.2 }}
      data-testid={`visit-card-${v.id}`}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={select}
      onKeyDown={onKey}
      className={cn(
        'group relative flex cursor-pointer flex-col gap-2 overflow-hidden rounded-xl border bg-card p-3.5 transition-all hover:shadow-sm focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none',
        selected ? 'border-primary ring-1 ring-primary/60 shadow-sm' : 'border-border hover:border-primary/50',
      )}
    >
      <span className={cn('absolute inset-y-0 left-0 w-1', accent)} />

      {/* Row 1: position, name, badges, ticket */}
      <div className="flex items-center justify-between gap-2 pl-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          {position ? (
            <span
              className="inline-flex min-w-9 items-center justify-center rounded-lg bg-primary px-2 py-0.5 text-center font-mono text-base font-black text-white"
              title={`Position #${position} in the queue`}
            >
              #{position}
            </span>
          ) : null}
          <h3 className="truncate text-sm font-semibold text-on-surface md:text-base">{name}</h3>
          <Badge tone="neutral" size="sm">
            {isAppt ? 'Appt' : walkInLabel}
          </Badge>
          {triage && (
            <Badge tone={triage.tone} variant={triage.variant} size="sm" className="font-bold">
              {triage.label}
            </Badge>
          )}
          {v.metadata?.whatsappDeliveryFailed && (
            <Badge
              tone="danger"
              size="sm"
              title={`WhatsApp delivery failed: ${v.metadata?.whatsappError || 'Unreachable phone or rate limited'}`}
            >
              WhatsApp failed
            </Badge>
          )}
          {runningLate && (
            <Badge
              tone="warning"
              size="sm"
              title={`Customer said at ${new Date(runningLate.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} they are running late`}
            >
              <Clock className="size-3" aria-hidden="true" />
              Late ~{runningLate.minutes}m
            </Badge>
          )}
          {payChip && (
            <Badge tone={payChip.tone} size="sm" dot>
              {payChip.label}
            </Badge>
          )}
        </div>
        <span className="shrink-0 rounded bg-primary/10 px-2 py-0.5 font-mono text-xs font-bold text-primary">
          {ticket}
        </span>
      </div>

      {/* Row 2: date and slot / waiting time */}
      <div className="flex flex-wrap items-center justify-between gap-y-1 pl-1.5 text-xs">
        <span className="flex items-center gap-1.5 font-medium text-on-surface-variant">
          <Calendar className="size-3.5 shrink-0" />
          {dateLabel || 'Today'}
        </span>
        {isUpcoming ? (
          <Badge tone="info" size="sm" className="gap-1.5">
            <Clock className="size-3.5 shrink-0" />
            Slot {slotLabel || 'scheduled'}
            {estimates?.estFinishTimeStr ? ` · finish ~${estimates.estFinishTimeStr}` : ''}
          </Badge>
        ) : (
          <span
            className={cn(
              'flex items-center gap-1.5 rounded px-2 py-0.5 font-medium',
              isStale
                ? 'bg-neutral-soft text-neutral'
                : isUrgent
                  ? 'bg-danger-soft font-bold text-danger'
                  : 'bg-warning-soft text-warning',
            )}
          >
            <Clock className="size-3.5 shrink-0" />
            <span>
              {isAppt ? `Slot ${slotLabel || 'scheduled'} · ` : ''}
              Waiting: {isStale ? '>24h (stale)' : `${waitMins}m`}
              {!isStale && estimates && estimates.estWaitMins !== null
                ? ` · est. ${estimates.isReadyNow ? 'ready now' : `~${estimates.estWaitMins}m`}`
                : ''}
              {!isStale && estimates?.estFinishTimeStr ? ` · finish ~${estimates.estFinishTimeStr}` : ''}
            </span>
            {isStale ? (
              <Button
                size="xs"
                variant="outline"
                className="ml-1 h-5 px-1.5 text-[10px] uppercase"
                onClick={stop(() => controller.requestNoShow(v))}
                title="Clear this stale ticket as No-Show"
              >
                Mark no-show
              </Button>
            ) : isOverdue ? (
              <Badge tone="danger" variant="solid" size="sm" className="ml-0.5 uppercase">
                Overdue
              </Badge>
            ) : isDelayed ? (
              <Badge tone="warning" variant="solid" size="sm" className="ml-0.5 uppercase">
                Delayed
              </Badge>
            ) : null}
          </span>
        )}
      </div>

      {/* Row 3: people before, quick actions */}
      <div className="flex items-center justify-between gap-2 border-t border-border/60 pl-1.5 pt-2">
        <span className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-on-surface-variant">
          <Users className="size-3.5 shrink-0" />
          Ahead:
          <strong className="font-mono font-semibold text-on-surface">{peopleBefore}</strong>
        </span>

        <div className="flex shrink-0 items-center gap-1.5">
          {isUpcoming ? (
            <span className="rounded bg-surface-container px-2 py-0.5 text-[11px] font-medium text-on-surface-variant">
              {minsUntil !== null && minsUntil > 0 ? `in ${minsUntil}m` : 'Scheduled'}
            </span>
          ) : inSvc ? (
            <>
              {prog.next && (
                <Button
                  size="xs"
                  onClick={stop(() => {
                    onSelect(v);
                    controller.openStageModal(v);
                  })}
                  title="Advance to next stage"
                >
                  <ArrowRight className="size-3.5" />
                  Advance
                </Button>
              )}
              <Button
                size="xs"
                variant="success"
                loading={controller.completingId === v.id}
                onClick={stop(() => controller.complete(v))}
                title="Complete visit"
              >
                <CheckCircle2 className="size-3.5" />
                Complete
              </Button>
            </>
          ) : v.currentState === 'PENDING_PAYMENT' ? (
            <Button size="xs" variant="outline" onClick={stop(select)}>
              Pay
            </Button>
          ) : (
            <>
              <Button
                size="xs"
                variant="outline"
                loading={controller.callingId === v.id}
                onClick={stop(() => controller.call(v))}
                title="Announce customer on TV display and WhatsApp"
              >
                <Megaphone className="size-3.5" />
                Announce
              </Button>
              <Button
                size="xs"
                variant={v.isToken ? 'secondary' : 'success'}
                loading={controller.startingId === v.id}
                onClick={stop(() => controller.start(v))}
              >
                <Play className="size-3" />
                {v.isToken ? 'Queued' : (prog.activeIndex ?? 0) > 0 ? `Start Stage ${(prog.activeIndex ?? 0) + 1}` : 'Start Service'}
              </Button>
            </>
          )}
        </div>
      </div>
    </motion.div>
  );
}
