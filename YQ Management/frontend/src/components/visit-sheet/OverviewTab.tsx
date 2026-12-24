import { partyText } from '@/components/live-board/board-model';
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRightLeft, Check, Clock, MessageSquareWarning, Star, UserX, X, CreditCard } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { useIndustry } from '@/hooks/useIndustry';
import { useLocation } from '@/components/LocationContext';
import { Badge, Button, Input, Notice, Textarea } from '@/components/ui';
import {
  formatAppointmentTime,
  formatDateTime,
  formatDuration,
  formatMinutesShort,
  getLateInfo,
  getSlotTimeRange,
  getStepProgression,
  getSteps,
  getVisitTimeEstimates,
  isAppointmentVisit,
  isClosedState,
  isEffectivelyInService,
  isInServiceState,
} from './helpers';
import { formatZoneShort, isDifferentFromBrowserZone } from '@/lib/branch-time';
import { Fact, Section, selectClass, type VisitTabProps } from './parts';
import { SavedRecords } from './SavedRecords';
import { useNow } from './useNow';
import { useBranchZone } from '@/hooks/useBranchZone';

export function OverviewTab({ visit, controller, peopleAhead, activeServingVisit }: VisitTabProps) {
  const industry = useIndustry();
  const { activeLocationId } = useLocation();
  const closed = isClosedState(visit.currentState);
  const isAppt = isAppointmentVisit(visit);
  const now = useNow(isInServiceState(visit.currentState) ? 1000 : 30000);

  const prog = getStepProgression(visit);
  const tz = useBranchZone(visit.locationId);
  const late = getLateInfo(visit, tz);
  const inService = isEffectivelyInService(visit, late, prog);
  const zoneTag = isDifferentFromBrowserZone(tz, visit.scheduledTime || now)
    ? formatZoneShort(tz, visit.scheduledTime || now)
    : null;
  const slot = getSlotTimeRange(visit, tz);
  const estimates = getVisitTimeEstimates(visit, peopleAhead, activeServingVisit, { tz, nowMs: now });
  const runningLate = (visit.metadata as AnyFixMe)?.runningLate as
    | { minutes?: number; at?: string }
    | undefined;

  const arrivalTs =
    visit.waitingStart ||
    visit.checkInTime ||
    visit.checkedInAt ||
    visit.actualArrival ||
    visit.arrivalTime ||
    (!isAppt ? visit.createdAt : null);

  const pendingCounter = visit.bookingPayments?.find((p: AnyFixMe) => p.status === 'PENDING_COUNTER');

  // ── Time facts ──
  const serviceStartTs = new Date(visit.serviceStart || visit.servedAt || visit.createdAt).getTime();
  const serviceSecs = Math.max(0, Math.floor((now - serviceStartTs) / 1000));
  const waitMins = arrivalTs ? Math.floor(Math.max(0, now - new Date(arrivalTs).getTime()) / 60000) : 0;
  const schedMs = visit.scheduledTime ? new Date(visit.scheduledTime).getTime() : null;
  const slotPassed = schedMs !== null && now > schedMs;

  // ── Stage timer ──
  const stageStart = prog.current?.activatedAt
    ? new Date(prog.current.activatedAt).getTime()
    : visit.serviceStart
      ? new Date(visit.serviceStart).getTime()
      : visit.servedAt
        ? new Date(visit.servedAt).getTime()
        : null;
  const stageSecs = stageStart ? Math.max(0, Math.floor((now - stageStart) / 1000)) : 0;
  const stageAllowed = prog.current?.templateStep?.expectedDuration || prog.current?.expectedDuration || null;
  const stageOverdue = Boolean(stageAllowed && stageSecs > stageAllowed * 60);

  return (
    <div className="flex flex-col gap-4">
      {pendingCounter && (
        <Notice
          tone="warning"
          icon={<CreditCard />}
          title="Payment required"
          action={
            <Button
              size="sm"
              onClick={() =>
                controller.openRecordPayment(visit, {
                  method: 'CASH',
                  amountCents: pendingCounter.amount || 0,
                  currency: pendingCounter.currency || 'ZAR',
                  pendingPaymentId: pendingCounter.id,
                })
              }
            >
              Record payment
            </Button>
          }
        >
          {pendingCounter.currency || 'ZAR'} {((pendingCounter.amount || 0) / 100).toFixed(2)} · cash at counter
        </Notice>
      )}

      {visit.metadata?.messageProblem && (
        <Notice tone="warning" icon={<MessageSquareWarning />} title="The last message did not reach this customer">
          {String(visit.metadata.messageProblem)} You can send it again under Messages.
        </Notice>
      )}

      {runningLate?.minutes && !closed && (
        <Notice
          tone="info"
          icon={<Clock />}
          title={`Customer notified: running ~${runningLate.minutes}m late`}
        >
          {runningLate.at ? `Reported at ${formatAppointmentTime(runningLate.at, tz) || 'recently'}${zoneTag ? ` ${zoneTag}` : ''}` : 'Arrival delayed'}
        </Notice>
      )}

      {late && !closed && (
        <Notice
          tone="warning"
          icon={<Clock />}
          title={`Customer overdue (${formatMinutesShort(late.minsOverdue)} past ${late.type === 'APPOINTMENT' ? 'slot' : 'check-in'})`}
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                controller.requestNoShow(
                  visit,
                  `Customer did not arrive / QR was never scanned (overdue by ${late.minsOverdue}m)`,
                )
              }
            >
              <UserX className="size-4" />
              No-show
            </Button>
          }
        >
          QR not scanned
        </Notice>
      )}

      <dl className="grid grid-cols-2 gap-2">
        <Fact label={isAppt ? 'Schedule' : 'Arrived'}>
          {isAppt ? (
            <>
              {slot
                ? `${slot.startStr} to ${slot.endStr}`
                : formatAppointmentTime(visit.scheduledTime, tz) || 'N/A'}
              {zoneTag ? <span className="ml-1 text-xs font-normal text-on-surface-variant">{zoneTag}</span> : null}
            </>
          ) : (
            formatDateTime(visit.waitingStart || visit.createdAt, tz)
          )}
        </Fact>
        <Fact label="People ahead">{peopleAhead}</Fact>

        {inService ? (
          <Fact label="Service duration">
            <span className="text-warning">{formatDuration(serviceSecs)}</span>
          </Fact>
        ) : isAppt && !arrivalTs ? (
          <Fact label="Arrival">
            <span className={slotPassed ? 'text-danger' : 'text-info'}>
              {slotPassed
                ? `Not checked in (${formatMinutesShort(Math.max(1, Math.floor((now - (schedMs as number)) / 60000)))} overdue)`
                : `Not checked in (slot ${formatAppointmentTime(visit.scheduledTime, tz) || 'scheduled'}${zoneTag ? ` ${zoneTag}` : ''})`}
            </span>
          </Fact>
        ) : (
          <Fact label="Waiting time">
            <span className="text-warning">{formatMinutesShort(waitMins)}</span>
          </Fact>
        )}

        {!inService && estimates.estWaitMins !== null && (
          <Fact label={estimates.isScheduledWait ? 'Starts in' : estimates.awaitingCheckIn ? 'Queue status' : 'Est. wait'}>
            <span className={estimates.isReadyNow ? 'text-success' : estimates.awaitingCheckIn ? 'text-warning' : 'text-info'}>
              {estimates.isReadyNow
                ? 'Ready now'
                : estimates.awaitingCheckIn
                  ? estimates.estWaitMins > 0
                    ? `On check-in (~${formatMinutesShort(estimates.estWaitMins)} queue)`
                    : 'On check-in'
                  : `~${formatMinutesShort(estimates.estWaitMins)}`}
            </span>
          </Fact>
        )}
        {estimates.estFinishTimeStr ? (
          <Fact label="Est. finish time">
            <span className="text-success">
              ~{estimates.estFinishTimeStr}
              {zoneTag ? <span className="ml-1 text-xs font-normal text-on-surface-variant">{zoneTag}</span> : null}
            </span>
            {estimates.estTotalMins && !inService ? (
              <span className="ml-1 text-xs font-normal text-on-surface-variant">
                (~{formatMinutesShort(estimates.estTotalMins)})
              </span>
            ) : null}
          </Fact>
        ) : estimates.awaitingCheckIn ? (
          <Fact label="Est. finish time">
            <span className="text-on-surface-variant">
              Pending check-in
              {estimates.estTotalMins ? ` (~${formatMinutesShort(estimates.estTotalMins)} service)` : ''}
            </span>
          </Fact>
        ) : null}

        <Fact label="Service" className="col-span-2">
          {visit.service?.name || 'Not chosen'}
          {partyText(visit)}
          {visit.service?.expectedDuration ? (
            <span className="ml-2 text-xs font-normal text-on-surface-variant">
              {visit.service.expectedDuration} mins
            </span>
          ) : null}
        </Fact>

        <Fact label={inService ? 'Current stage' : visit.currentState === 'SCHEDULED' ? 'Booked service' : 'Waiting for stage'}>
          {prog.current?.name ||
            visit.service?.name ||
            (inService ? 'In service' : visit.currentState.replace(/_/g, ' '))}
          {prog.totalSteps > 1 && (
            <span className="ml-1 text-xs font-normal text-on-surface-variant">
              ({(prog.activeIndex ?? 0) + 1}/{prog.totalSteps})
            </span>
          )}
        </Fact>
        {prog.next ? (
          <Fact label="Next stage">{prog.next.name}</Fact>
        ) : (
          <Fact label="Source">
            <span className="capitalize">
              {String(visit.source || visit.bookingSource || (isAppt ? 'appointment' : 'walk-in'))
                .toLowerCase()
                .replace(/_/g, ' ')}
            </span>
          </Fact>
        )}
      </dl>

      {inService && prog.current && stageStart && (
        <div
          className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs ${
            stageOverdue ? 'bg-danger-soft text-danger' : 'bg-surface-container text-on-surface-variant'
          }`}
        >
          <Clock className="size-3.5 shrink-0" />
          <span>
            Stage time <strong className="font-mono">{formatDuration(stageSecs)}</strong>
            {stageAllowed ? ` / ${stageAllowed}m allowed` : ''}
          </span>
          {stageOverdue && (
            <Badge tone="danger" variant="solid" size="sm" className="ml-auto">
              Overdue
            </Badge>
          )}
        </div>
      )}

      {!closed && <RoomAssign visit={visit} controller={controller} />}
      {!closed && <TransferControl visit={visit} controller={controller} activeLocationId={activeLocationId} />}

      {!visit.isToken && visit._type !== 'Appointment' && <SavedRecords visitId={visit.id} />}
      <NotesEditor visit={visit} controller={controller} placeholder={industry.notesPlaceholder} />
      <TagsEditor visit={visit} controller={controller} />
      <FormResponses visit={visit} />
      <Rating visit={visit} />
    </div>
  );
}

// ── Room ────────────────────────────────────────────────────────────────────

/** Where the customer goes. The lobby screen names it when they are called. */
function RoomAssign({ visit, controller }: Pick<VisitTabProps, 'visit' | 'controller'>) {
  const { data } = useQuery<AnyFixMe[]>({
    queryKey: ['resources'],
    queryFn: async () => (await fetchApi('/resource')) ?? [],
  });
  const resources = (data ?? []).filter((r) => !r.locationId || r.locationId === visit.locationId);
  if (visit.isToken || resources.length === 0) return null;
  return (
    <Section title="Room or equipment">
      <select
        aria-label="Room or equipment"
        value={visit.resourceId || ''}
        onChange={(e) => controller.assignResource(visit, e.target.value)}
        className={selectClass}
      >
        <option value="">Not chosen</option>
        {resources.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
    </Section>
  );
}

// ── Transfer to another queue ────────────────────────────────────────────────

function TransferControl({
  visit,
  controller,
  activeLocationId,
}: Pick<VisitTabProps, 'visit' | 'controller'> & { activeLocationId: string | null }) {
  const [target, setTarget] = useState('');
  const locParam = activeLocationId && activeLocationId !== 'all' ? `?locationId=${activeLocationId}` : '';
  const { data: queues = [] } = useQuery({
    queryKey: ['queues', activeLocationId],
    queryFn: () => fetchApi(`/queue${locParam}`),
  });

  // The API refuses a manual transfer while the journey has live steps.
  const hasLiveSteps = getSteps(visit).some((s) => ['PENDING', 'ACTIVE', 'QUEUED', 'IN_PROGRESS'].includes(s.status));
  const canTransfer =
    !visit.isToken &&
    !!visit.queueId &&
    ['WAITING', 'CHECKED_IN', 'CALLED', 'ASSIGNED', 'TRANSFERRED', 'ON_HOLD'].includes(visit.currentState) &&
    !hasLiveSteps;
  const options = (Array.isArray(queues) ? queues : []).filter((q: AnyFixMe) => q.id !== visit.queueId);
  if (!canTransfer || options.length === 0) return null;

  return (
    <Section title="Transfer to another queue">
      <div className="flex items-center gap-2">
        <select
          aria-label="Target queue"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          className={selectClass}
        >
          <option value="">Choose a queue</option>
          {options.map((q: AnyFixMe) => (
            <option key={q.id} value={q.id}>
              {q.name}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          variant="outline"
          disabled={!target}
          loading={controller.isTransferring}
          onClick={async () => {
            try {
              await controller.transfer(visit, target);
              setTarget('');
            } catch {
              /* toasted by the mutation */
            }
          }}
        >
          <ArrowRightLeft className="size-4" />
          Transfer
        </Button>
      </div>
    </Section>
  );
}

// ── Notes ────────────────────────────────────────────────────────────────────

function NotesEditor({
  visit,
  controller,
  placeholder,
}: Pick<VisitTabProps, 'visit' | 'controller'> & { placeholder?: string }) {
  const [notes, setNotes] = useState(visit.notes || '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Follow the server copy when it changes (other visit, refetch), without an effect.
  // Text someone is still typing is kept when only the server copy moved.
  const syncKey = `${visit.id}|${visit.notes ?? ''}`;
  const [seen, setSeen] = useState({ key: syncKey, id: visit.id, notes: visit.notes || '' });
  if (seen.key !== syncKey) {
    const typed = seen.id === visit.id && notes.trim() !== seen.notes.trim();
    setSeen({ key: syncKey, id: visit.id, notes: visit.notes || '' });
    if (!typed) setNotes(visit.notes || '');
  }

  const dirty = notes.trim() !== (visit.notes || '').trim();
  // Not known yet (offline copy without notes): typing here could overwrite real ones.
  const locked = visit.isToken || Boolean(visit.deviceCopy);

  const save = async () => {
    if (!dirty || locked) return;
    setSaving(true);
    setSaved(false);
    try {
      await controller.saveNotes(visit, notes.trim());
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {
      /* toasted by the mutation */
    } finally {
      setSaving(false);
    }
  };

  return (
    <Section
      title="Staff notes"
      action={
        <span className="flex items-center gap-1.5 text-xs">
          {saving && <span className="animate-pulse text-primary">Saving...</span>}
          {saved && (
            <span className="flex items-center gap-1 text-success">
              <Check className="size-3.5" /> Saved
            </span>
          )}
        </span>
      }
    >
      <Textarea
        rows={2}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        onBlur={save}
        aria-label="Staff notes"
        disabled={locked}
        placeholder={
          visit.deviceCopy
            ? 'Notes are not available until the connection is back'
            : placeholder || 'Add private notes for staff (saves when you click away)'
        }
        className="min-h-16 resize-y text-[13px]"
      />
    </Section>
  );
}

// ── Tags ─────────────────────────────────────────────────────────────────────

function TagsEditor({ visit, controller }: Pick<VisitTabProps, 'visit' | 'controller'>) {
  const [tags, setTags] = useState<string[]>(Array.isArray(visit.tags) ? visit.tags : []);
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState('');

  const syncKey = `${visit.id}|${JSON.stringify(visit.tags ?? [])}`;
  const [seenKey, setSeenKey] = useState(syncKey);
  if (seenKey !== syncKey) {
    setSeenKey(syncKey);
    setTags(Array.isArray(visit.tags) ? visit.tags : []);
  }

  if (visit.isToken) return null;

  const commit = async (next: string[]) => {
    const prev = tags;
    setTags(next);
    try {
      await controller.saveTags(visit, next);
    } catch {
      setTags(prev);
    }
  };

  const add = () => {
    const t = input.trim();
    setInput('');
    if (!t || tags.includes(t)) return;
    commit([...tags, t]);
  };

  return (
    <Section
      title="Tags"
      action={
        <button
          type="button"
          onClick={() => {
            if (editing && input.trim()) add();
            setEditing(!editing);
          }}
          className="cursor-pointer text-xs font-semibold text-primary hover:underline"
        >
          {editing ? 'Done' : 'Edit'}
        </button>
      }
    >
      {editing && (
        <div className="flex gap-2">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
            placeholder="Add a tag"
            className="h-9 text-[13px]"
          />
          <Button size="sm" onClick={add} disabled={!input.trim()}>
            Add
          </Button>
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {tags.length > 0 ? (
          tags.map((tag) => (
            <Badge key={tag} tone="info" size="sm">
              {tag}
              {editing && (
                <button
                  type="button"
                  aria-label={`Remove tag ${tag}`}
                  onClick={() => commit(tags.filter((t) => t !== tag))}
                  className="-mr-0.5 cursor-pointer opacity-70 hover:opacity-100"
                >
                  <X className="size-3" />
                </button>
              )}
            </Badge>
          ))
        ) : (
          <span className="text-xs italic text-on-surface-variant">No tags assigned</span>
        )}
      </div>
    </Section>
  );
}

// ── Booking form answers & rating ────────────────────────────────────────────

function FormResponses({ visit }: { visit: AnyFixMe }) {
  const entries = Object.entries(visit.formResponses || {}).filter(
    ([, val]) => val !== null && val !== undefined && String(val).trim() !== '',
  );
  if (entries.length === 0) return null;
  return (
    <Section title="Booking questions">
      <div className="flex flex-col gap-1.5 rounded-lg bg-surface-container px-3 py-2.5">
        {entries.map(([key, val]) => {
          const label = key
            .replace(/_/g, ' ')
            .replace(/([A-Z])/g, ' $1')
            .replace(/^./, (s) => s.toUpperCase())
            .trim();
          return (
            <div key={key} className="flex items-baseline gap-2 text-sm leading-relaxed">
              <span className="shrink-0 text-on-surface-variant">{label}:</span>
              <span className="min-w-0 break-words font-medium text-on-surface">
                {typeof val === 'boolean' ? (val ? 'Yes' : 'No') : String(val)}
              </span>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function Rating({ visit }: { visit: AnyFixMe }) {
  if (visit.rating === null || visit.rating === undefined) return null;
  const answers = Object.entries(visit.metadata?.feedbackAnswers ?? {});
  return (
    <Section title="Customer rating">
      <div className="rounded-lg bg-warning-soft px-3 py-2.5 text-warning">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">{visit.rating} / 5</span>
          <span className="flex items-center gap-0.5" aria-hidden>
            {[1, 2, 3, 4, 5].map((s) => (
              <Star key={s} className={`size-3.5 ${s <= visit.rating ? 'fill-current' : 'opacity-30'}`} />
            ))}
          </span>
        </div>
        {visit.feedbackText && (
          <p className="mt-1.5 border-l-2 border-current pl-2 text-xs italic">&ldquo;{visit.feedbackText}&rdquo;</p>
        )}
      </div>
      {answers.length > 0 && (
        <dl className="mt-2 space-y-1.5 text-sm">
          {answers.map(([question, answer]) => (
            <div key={question}>
              <dt className="text-xs text-on-surface-variant">{question}</dt>
              <dd className="text-on-surface">{String(answer)}</dd>
            </div>
          ))}
        </dl>
      )}
    </Section>
  );
}
