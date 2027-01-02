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
  formatDuration,
  formatMinutesShort,
  getLateInfo,
  getStepProgression,
  getSteps,
  isClosedState,
  isEffectivelyInService,
  isInServiceState,
  isPureAppointment,
} from './helpers';
import { BookingAnswers } from './BookingAnswers';
import { Fact, Section, selectClass, type VisitTabProps } from './parts';
import { SavedRecords } from './SavedRecords';
import { useNow } from './useNow';
import { visitFacts } from './visit-facts';
import { formatMinorCurrency } from '@/lib/currency';
import { useBranchZone } from '@/hooks/useBranchZone';

export function OverviewTab({ visit, controller }: VisitTabProps) {
  const industry = useIndustry();
  const { activeLocationId } = useLocation();
  const closed = isClosedState(visit.currentState);
  const now = useNow(isInServiceState(visit.currentState) ? 1000 : 30000);

  const prog = getStepProgression(visit);
  const tz = useBranchZone(visit.locationId);
  const late = getLateInfo(visit, tz);
  const inService = isEffectivelyInService(visit, late, prog);
  const runningLate = (visit.metadata as AnyFixMe)?.runningLate as
    | { minutes?: number; at?: string }
    | undefined;
  const pendingCounter = visit.bookingPayments?.find((p: AnyFixMe) => p.status === 'PENDING_COUNTER');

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
          title={`${formatMinorCurrency(pendingCounter.amount || 0, pendingCounter.currency || 'ZAR')} to pay`}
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
              Take payment
            </Button>
          }
        >
          They pay at the desk.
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
          title={`They say they are ${runningLate.minutes} min late`}
        >
          {runningLate.at ? `Told us at ${formatAppointmentTime(runningLate.at, tz)}.` : 'Told us from their ticket.'}
        </Notice>
      )}

      {late && !closed && (
        <Notice
          tone="warning"
          icon={<Clock />}
          title={`${formatMinutesShort(late.minsOverdue)} late`}
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => controller.requestNoShow(visit, `Did not arrive (${formatMinutesShort(late.minsOverdue)} late)`)}
            >
              <UserX className="size-4" />
              No-show
            </Button>
          }
        >
          They have not checked in yet.
        </Notice>
      )}

      <dl className="grid grid-cols-2 gap-2">
        {visitFacts(visit, tz, now).map((fact) => (
          <Fact key={fact.label} label={fact.label} className={fact.wide ? 'col-span-2' : undefined}>
            <span className={fact.tone === 'warning' ? 'text-warning' : undefined}>{fact.value}</span>
            {fact.label === 'Service' && partyText(visit)}
            {fact.note && <span className="ml-2 text-xs font-normal text-on-surface-variant">{fact.note}</span>}
          </Fact>
        ))}
      </dl>

      <Answers visit={visit} />

      {inService && prog.current && stageStart && (
        <div
          className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs ${
            stageOverdue ? 'bg-danger-soft text-danger' : 'bg-surface-container text-on-surface-variant'
          }`}
        >
          <Clock className="size-3.5 shrink-0" />
          <span>
            This stage: <strong className="font-mono">{formatDuration(stageSecs)}</strong>
            {stageAllowed ? ` of ${stageAllowed}m` : ''}
          </span>
          {stageOverdue && (
            <Badge tone="danger" variant="solid" size="sm" className="ml-auto">
              Over time
            </Badge>
          )}
        </div>
      )}

      {!closed && <RoomAssign visit={visit} controller={controller} />}
      {!closed && <TransferControl visit={visit} controller={controller} activeLocationId={activeLocationId} />}

      {!visit.isToken && visit._type !== 'Appointment' && <SavedRecords visitId={visit.id} />}
      <NotesEditor visit={visit} controller={controller} placeholder={industry.notesPlaceholder} />
      {/* A booking gets tags once it is a visit. */}
      {!isPureAppointment(visit) && <TagsEditor visit={visit} controller={controller} />}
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
        value={visit.assignedResourceId || ''}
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
    <Section title="Move to another line">
      <div className="flex items-center gap-2">
        <select
          aria-label="Line"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          className={selectClass}
        >
          <option value="">Choose a line</option>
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
          Move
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
          <span className="text-xs italic text-on-surface-variant">No tags yet</span>
        )}
      </div>
    </Section>
  );
}

// ── Booking form answers & rating ────────────────────────────────────────────

function Answers({ visit }: { visit: AnyFixMe }) {
  if (!visit.answers?.length) return null;
  return (
    <Section title="Their answers">
      <BookingAnswers answers={visit.answers} />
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
