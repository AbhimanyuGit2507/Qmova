import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { addDays, format } from 'date-fns';
import { HEALTH_URGENCY, URGENT_PRIORITY, clockMinutes } from '@yq/shared';
import type { Country } from 'react-phone-number-input';
import { fetchApi } from '../../lib/api';
import { cn } from '@/lib/utils';
import { inScope, worksAt } from '@/lib/access-scope';
import { openRangesOn } from '@/lib/service-day';
import { normalizeSlots } from '@/lib/slots';
import { useAuth } from '../AuthContext';
import PhoneInput from '../PhoneInput';
import {
  Button,
  Dialog,
  DialogBody,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Notice,
  Spinner,
  Tabs,
  Textarea,
  fieldBase,
} from '../ui';
import { branchInstant, formatBranchTime, locationZone } from '@/lib/branch-time';
import { countryForZone } from '../../lib/country-codes';
import { useBranchZone } from '@/hooks/useBranchZone';
import { useIndustry } from '@/hooks/useIndustry';
import { useLineOutlook, walkInWarning } from '@/hooks/useLineOutlook';
import { useKnownCustomers } from '@/hooks/useKnownCustomers';
import { KnownCustomers } from './KnownCustomers';

interface CreateVisitModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultLocationId?: string;
  initialMode?: 'walkin' | 'appointment';
  /** Prefill from a link such as the Inbox's `?new=true&name=&phone=`. */
  initialName?: string;
  initialPhone?: string;
}

const DAY = 'yyyy-MM-dd';
const selectClass = cn(fieldBase, 'h-11 cursor-pointer text-base sm:h-10 sm:text-sm');
const inputClass = 'h-11 text-base sm:h-10 sm:text-sm';

/** Green, yellow, orange, red: the colours clinics already sort patients by. */
const URGENCY_DOT: Record<number, string> = {
  0: 'bg-green-600',
  100: 'bg-yellow-400',
  500: 'bg-orange-500',
  1000: 'bg-red-600',
};

const blank = (name = '', phone = '') => ({
  name,
  phone,
  email: '',
  age: '',
  gender: '',
  guests: '0',
  notes: '',
  priority: 0,
  serviceId: '',
  queueId: '',
  day: format(new Date(), DAY),
  /** An ISO start from the list, or "HH:mm" typed by hand. */
  time: '',
  ownTime: false,
});

/** The one form for "someone is here" and "someone wants a time". */
export function CreateVisitModal({
  isOpen,
  onClose,
  defaultLocationId,
  initialMode = 'walkin',
  initialName = '',
  initialPhone = '',
}: CreateVisitModalProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const industry = useIndustry();
  const isHealth = industry.id === 'healthcare';

  const [mode, setMode] = useState(initialMode);
  const [more, setMore] = useState(false);
  const [draft, setDraft] = useState(() => blank(initialName, initialPhone));
  const set = (patch: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...patch }));

  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setMode(initialMode);
      setMore(false);
      setDraft(blank(initialName, initialPhone));
    }
  }

  const { data: allLocations } = useQuery({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location'),
    enabled: isOpen,
  });
  const { data: allServices } = useQuery({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service'),
    enabled: isOpen,
  });

  const seesAll = ['SUPER_ADMIN', 'OWNER', 'ADMIN'].includes(user?.role ?? '');
  const branch = defaultLocationId && defaultLocationId !== 'all' ? defaultLocationId : null;
  const locations = (Array.isArray(allLocations) ? allLocations : []).filter(
    (l) => worksAt(user, l.id),
  );
  const services = (Array.isArray(allServices) ? allServices : []).filter(
    (s) =>
      !s.isArchived &&
      (seesAll || inScope(user?.allowedServiceIds, s.id)) &&
      (!branch || !s.locationId || s.locationId === branch),
  );
  // Nothing to choose when the business offers one thing.
  const service = services.find((s) => s.id === draft.serviceId) ?? (services.length === 1 ? services[0] : undefined);
  const locationId: string = service?.locationId || branch || locations[0]?.id || '';
  const tz = locationZone(locations, locationId);
  const country = countryForZone(useBranchZone(locationId)) as Country | undefined;
  const branchName = (id?: string) => (locations.length > 1 ? locations.find((l) => l.id === id)?.name : undefined);

  const { data: queues } = useQuery({
    queryKey: ['queues-for-location', locationId],
    queryFn: () => fetchApi(`/queue?locationId=${locationId}`),
    enabled: isOpen && more && mode === 'walkin' && !!locationId,
  });
  const lines = (Array.isArray(queues) ? queues : []).filter((q) =>
    q.services?.some((s: AnyFixMe) => s.id === service?.id),
  );

  const outlook = useLineOutlook(locationId, isOpen && mode === 'walkin' && !!locationId);
  const warning = mode === 'walkin' ? walkInWarning(outlook, service?.id, draft.queueId || undefined) : null;

  const { data: rawSlots, isLoading: loadingSlots } = useQuery({
    queryKey: ['available-slots', service?.id, draft.day],
    queryFn: () => fetchApi(`/service/${service!.id}/slots?date=${draft.day}`),
    enabled: isOpen && mode === 'appointment' && !!service && !!draft.day,
  });
  const slots = normalizeSlots(rawSlots).filter((s) => s.available);

  const known = useKnownCustomers(draft.name, draft.phone, isOpen);

  const done = (message: string) => {
    for (const key of ['visits', 'service-desk', 'appointments', 'schedule-view', 'customers', 'known-customers'])
      void queryClient.invalidateQueries({ queryKey: [key] });
    toast.success(message);
    onClose();
  };

  const start = !draft.time
    ? null
    : draft.ownTime
      ? branchInstant(draft.day, draft.time, tz)
      : new Date(draft.time);

  const save = useMutation({
    mutationFn: async () => {
      const person = {
        customerName: draft.name.trim(),
        phone: draft.phone || undefined,
        email: draft.email.trim() || undefined,
      };
      const age = draft.age ? parseInt(draft.age, 10) : undefined;
      const gender = draft.gender || undefined;
      const shared = {
        ...person,
        locationId,
        serviceId: service!.id,
        accompanyingGuests: parseInt(draft.guests, 10) || 0,
      };
      if (mode === 'walkin') {
        return fetchApi('/visits/staff-walkin', {
          method: 'POST',
          body: JSON.stringify({
            ...shared,
            age,
            gender,
            queueId: draft.queueId || undefined,
            notes: draft.notes.trim() || undefined,
            priority: draft.priority,
          }),
        });
      }
      const minutes = service!.expectedDuration || 30;
      return fetchApi('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          ...shared,
          scheduledStart: start!.toISOString(),
          scheduledEnd: new Date(start!.getTime() + minutes * 60000).toISOString(),
          customerNotes: draft.notes.trim() || undefined,
          bookingSource: 'RECEPTION',
          status: 'CONFIRMED',
          formData: { age, gender },
        }),
      });
    },
    onSuccess: () => {
      const who = draft.name.trim();
      done(mode === 'walkin' ? `${who} is in the line` : `${who} is booked for ${formatBranchTime(start!, tz)}`);
    },
    onError: (err: Error) =>
      toast.error(err.message || (mode === 'walkin' ? 'Could not add them to the line' : 'Could not book this time')),
  });

  // A time typed by hand can be any time: say so when nobody is there.
  const closedThen = Boolean(
    draft.ownTime &&
      draft.time &&
      service &&
      !openRangesOn(service, locations.find((l) => l.id === locationId), draft.day).some(
        (r) => clockMinutes(draft.time)! >= r.from && clockMinutes(draft.time)! < r.to,
      ),
  );

  const ready = Boolean(draft.name.trim() && service && (mode === 'walkin' || start));
  const today = new Date();
  const days = [0, 1, 2, 3].map((n) => {
    const d = addDays(today, n);
    return { value: format(d, DAY), label: n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : format(d, 'EEE d MMM') };
  });

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !save.isPending) onClose();
      }}
      flush
    >
      <DialogHeader onClose={onClose}>
        <DialogTitle>New visit</DialogTitle>
      </DialogHeader>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !save.isPending) save.mutate();
        }}
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <DialogBody className="space-y-4">
          <Tabs
            variant="pills"
            aria-label="When"
            value={mode}
            onChange={setMode}
            items={[
              { id: 'walkin', label: 'Here now' },
              { id: 'appointment', label: 'Book a time' },
            ]}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required>
              <Input
                value={draft.name}
                onChange={(e) => set({ name: e.target.value })}
                autoFocus
                autoComplete="off"
                placeholder="e.g. John Doe"
                className={inputClass}
              />
            </Field>
            <div className="space-y-1.5">
              <span className="block text-sm leading-5 font-medium text-on-surface">Phone</span>
              <div className="flex h-11 items-center rounded-lg border border-input bg-surface-container-lowest px-3 transition-colors focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/25 sm:h-10">
                <PhoneInput
                  defaultCountry={country}
                  value={draft.phone}
                  onChange={(phone) => set({ phone })}
                  placeholder="For updates by WhatsApp"
                  className="text-base text-on-surface sm:text-sm"
                />
              </div>
            </div>
          </div>
          <KnownCustomers
            people={known}
            name={draft.name}
            phone={draft.phone}
            onPick={(p) => set({ name: p.name, phone: p.phone || draft.phone, email: p.email || draft.email })}
          />

          {services.length === 1 ? null : (
            <Field label="Service" required>
              <select
                value={draft.serviceId}
                onChange={(e) => set({ serviceId: e.target.value, queueId: '', time: '' })}
                className={selectClass}
              >
                <option value="">{services.length ? 'Choose a service' : 'No services yet'}</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {[s.name, branchName(s.locationId)].filter(Boolean).join(', ')}
                  </option>
                ))}
              </select>
            </Field>
          )}

          {warning && <Notice tone="warning">{warning}</Notice>}

          {mode === 'appointment' && (
            <fieldset className="space-y-3">
              <legend className="text-sm font-medium text-on-surface">Day and time</legend>
              <div className="flex flex-wrap gap-2">
                {days.map((d) => (
                  <Button
                    key={d.value}
                    type="button"
                    variant={draft.day === d.value ? 'default' : 'outline'}
                    aria-pressed={draft.day === d.value}
                    onClick={() => set({ day: d.value, time: '' })}
                  >
                    {d.label}
                  </Button>
                ))}
                <Input
                  type="date"
                  aria-label="Another day"
                  value={draft.day}
                  min={days[0].value}
                  onChange={(e) => set({ day: e.target.value, time: '' })}
                  className="h-9 w-40"
                />
              </div>
              {draft.ownTime ? (
                <Input
                  type="time"
                  aria-label="Time"
                  value={draft.time}
                  onChange={(e) => set({ time: e.target.value })}
                  className={cn(inputClass, 'w-40')}
                />
              ) : !service ? (
                <p className="text-sm text-on-surface-variant">Choose a service to see free times.</p>
              ) : loadingSlots ? (
                <Spinner />
              ) : slots.length === 0 ? (
                <p className="text-sm text-on-surface-variant">No free times on this day.</p>
              ) : (
                <div className="grid max-h-44 grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-5">
                  {slots.map((slot) => (
                    <button
                      key={slot.time}
                      type="button"
                      aria-pressed={draft.time === slot.time}
                      onClick={() => set({ time: slot.time })}
                      className={cn(
                        'min-h-11 cursor-pointer rounded-lg border text-sm font-medium tabular-nums',
                        draft.time === slot.time
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-card text-on-surface hover:border-primary',
                      )}
                    >
                      {formatBranchTime(slot.time, tz)}
                    </button>
                  ))}
                </div>
              )}
              {closedThen && <Notice tone="warning">This is outside opening hours.</Notice>}
              <button
                type="button"
                onClick={() => set({ ownTime: !draft.ownTime, time: '' })}
                className="min-h-11 cursor-pointer text-sm font-medium text-primary hover:underline"
              >
                {draft.ownTime ? 'Show free times' : 'Type a time instead'}
              </button>
            </fieldset>
          )}

          {service?.asksPartySize && (
            <Field label="How many people?">
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={100}
                value={draft.guests === '' ? '' : String(Number(draft.guests) + 1)}
                onChange={(e) => set({ guests: e.target.value ? String(Math.max(1, Number(e.target.value)) - 1) : '' })}
                className={cn(inputClass, 'w-28')}
              />
            </Field>
          )}

          {mode === 'walkin' &&
            (isHealth ? (
              <fieldset>
                <legend className="mb-1.5 text-sm font-medium text-on-surface">How urgent?</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {HEALTH_URGENCY.map((level) => (
                    <label
                      key={level.priority}
                      className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-2 text-sm font-medium text-on-surface has-checked:border-primary has-checked:bg-primary/5 has-checked:ring-1 has-checked:ring-primary has-focus-visible:ring-2 has-focus-visible:ring-ring"
                    >
                      <input
                        type="radio"
                        name="urgency"
                        className="sr-only"
                        checked={draft.priority === level.priority}
                        onChange={() => set({ priority: level.priority })}
                      />
                      <span className={cn('size-3 shrink-0 rounded-full', URGENCY_DOT[level.priority])} aria-hidden />
                      {level.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : (
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-on-surface">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={draft.priority > 0}
                  onChange={(e) => set({ priority: e.target.checked ? URGENT_PRIORITY : 0 })}
                />
                Urgent, goes to the front of the line
              </label>
            ))}

          <button
            type="button"
            aria-expanded={more}
            onClick={() => setMore(!more)}
            className="flex min-h-11 cursor-pointer items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            More details
            <ChevronDown className={cn('size-4 transition-transform', more && 'rotate-180')} aria-hidden />
          </button>
          {more && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Note for the team" hint="The customer doesn't see this." className="sm:col-span-2">
                <Textarea
                  rows={2}
                  value={draft.notes}
                  onChange={(e) => set({ notes: e.target.value })}
                  placeholder={industry.notesPlaceholder}
                />
              </Field>
              <Field label="Email">
                <Input type="email" value={draft.email} onChange={(e) => set({ email: e.target.value })} className={inputClass} />
              </Field>
              {!service?.asksPartySize && (
                <Field label="People with them">
                  <Input
                    type="number"
                    min={0}
                    max={50}
                    value={draft.guests}
                    onChange={(e) => set({ guests: e.target.value })}
                    className={inputClass}
                  />
                </Field>
              )}
              {isHealth && (
                <>
                  <Field label="Age">
                    <Input
                      type="number"
                      min={0}
                      max={150}
                      value={draft.age}
                      onChange={(e) => set({ age: e.target.value })}
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Gender">
                    <select value={draft.gender} onChange={(e) => set({ gender: e.target.value })} className={selectClass}>
                      <option value="">Not given</option>
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                    </select>
                  </Field>
                </>
              )}
              {mode === 'walkin' && lines.length > 1 && (
                <Field label="Line" className="sm:col-span-2">
                  <select value={draft.queueId} onChange={(e) => set({ queueId: e.target.value })} className={selectClass}>
                    <option value="">First open line</option>
                    {lines.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.name}
                        {q.status === 'ACTIVE' ? '' : ' (paused)'}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending} disabled={!ready}>
            {mode === 'walkin' ? (warning ? 'Add anyway' : 'Add to the line') : start ? `Book ${formatBranchTime(start, tz)}` : 'Book'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
