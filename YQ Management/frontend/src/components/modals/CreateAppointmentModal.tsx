import { normalizeSlots } from '../../lib/slots';
import React, { useEffect, useRef, useState } from 'react';
import { ListOrdered, QrCode, Repeat, TriangleAlert } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, format, parseISO } from 'date-fns';
import { useRouter } from 'next/router';
import { toast } from 'sonner';
import PhoneInput from 'react-phone-number-input';
import { tidyPhone } from '@/lib/tidy-phone';
import 'react-phone-number-input/style.css';
import { fetchApi } from '../../lib/api';
import { cn } from '@/lib/utils';
import { usePlan } from '../../hooks/usePlan';
import { QuotaExhaustedModal } from '../QuotaExhaustedModal';
import { countryForZone, detectCountryCode, getInitialCountryIso } from '../../lib/country-codes';
import { useBranchZone } from '@/hooks/useBranchZone';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Switch,
  Tabs,
  Textarea,
  fieldBase,
} from '../ui';
import { branchInstant, formatBranchTime, isOtherZone, locationZone, zoneCity } from '@/lib/branch-time';
import { bookedText, bookingWarnings, waitingFor } from '@/lib/booking-time';
import { bookingHref, bookingToastId, markBookedHere } from '@/lib/booked-here';

export interface MadeBooking {
  id: string | null;
  start: string;
  locationId: string;
}

interface CreateAppointmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDate?: string;
  initialTime?: string;
  initialLocationId?: string | null;
  /** The column that was clicked on the calendar. */
  initialStaffId?: string | null;
  initialResourceId?: string | null;
  /** People and spaces to choose from. Without them the form does not ask. */
  staff?: AnyFixMe[];
  resources?: AnyFixMe[];
  /** Show the booking on the page behind. Return false when it cannot be shown there. */
  onCreated?: (booking: MadeBooking) => boolean;
  /** Book this person from the waitlist, instead of somebody new. */
  waiting?: WaitingCustomer | null;
}

/** Someone on the waitlist who is being given a time. */
export interface WaitingCustomer {
  id: string;
  name: string;
  phone?: string | null;
  serviceId: string;
  locationId: string;
  staffId?: string | null;
  windowStart?: string | null;
  windowEnd?: string | null;
  notes?: string | null;
}

const NO_ONE: AnyFixMe[] = [];

/** Someone, or a space, without a branch belongs to all of them. */
const atBranch = (x: AnyFixMe | undefined, branchId: string) =>
  !x?.locationId || !branchId || x.locationId === branchId;

export function CreateAppointmentModal({
  isOpen,
  onClose,
  initialDate,
  initialTime,
  initialLocationId,
  initialStaffId,
  initialResourceId,
  staff = NO_ONE,
  resources = NO_ONE,
  onCreated,
  waiting = null,
}: CreateAppointmentModalProps) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [accompanyingGuests, setAccompanyingGuests] = useState(0);

  const [isBlockMode, setIsBlockMode] = useState(false);
  const [isCustomTime, setIsCustomTime] = useState(false);

  const [locationId, setLocationId] = useState('');
  const branchZone = useBranchZone(locationId);
  const [queueId, setQueueId] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [staffId, setStaffId] = useState('');
  const [resourceId, setResourceId] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [notes, setNotes] = useState('');
  const [repeatSeries, setRepeatSeries] = useState(false);
  const [seriesFrequency, setSeriesFrequency] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY'>('WEEKLY');
  const [seriesInterval, setSeriesInterval] = useState(1);
  const [seriesOccurrences, setSeriesOccurrences] = useState(4);
  const [seriesPreview, setSeriesPreview] = useState<{
    total: number;
    conflicts: number;
    occurrences: Array<{ scheduledStart: string; available: boolean }>;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isPreviewingSeries, setIsPreviewingSeries] = useState(false);
  const [defaultCountry, setDefaultCountry] = useState<AnyFixMe>(() => getInitialCountryIso());

  const queryClient = useQueryClient();
  const plan = usePlan();

  const [wasOpen, setWasOpen] = useState(false);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen && initialDate) {
      setScheduledDate(initialDate);
      setIsCustomTime(Boolean(initialTime));
      setScheduledTime(initialTime ?? '');
      setStaffId(initialStaffId ?? '');
      setResourceId(initialResourceId ?? '');
      if (initialLocationId && initialLocationId !== 'all') setLocationId(initialLocationId);
      if (waiting) {
        setName(waiting.name);
        setLocationId(waiting.locationId);
        setServiceId(waiting.serviceId);
        setStaffId(initialStaffId ?? waiting.staffId ?? '');
        setNotes(waiting.notes ?? '');
      }
    }
  }

  // One person per form: looking again, or trying again after "taken", must not add them twice.
  const savedCustomer = useRef<{ key: string; id: string } | null>(null);
  const customerFor = async (): Promise<string> => {
    const details = { name: name.trim(), phone: phone || undefined, email: email || undefined };
    const key = JSON.stringify(details);
    if (savedCustomer.current?.key !== key) {
      const saved = await fetchApi<{ id: string }>('/customer', { method: 'POST', body: JSON.stringify(details) });
      savedCustomer.current = { key, id: saved!.id };
    }
    return savedCustomer.current.id;
  };

  const { data: locations = [] } = useQuery({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location'),
    enabled: isOpen,
  });

  useEffect(() => {
    if (isOpen) {
      if (typeof window !== 'undefined') {
        const saved = localStorage.getItem('qmova_scanner_country');
        if (saved) {
          // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring the saved country when the modal opens
          setDefaultCountry(saved);
        } else {
          detectCountryCode().then((country) => {
            if (country) setDefaultCountry(country.country);
          });
        }
      }

      if (locations.length === 1 && !locationId) {
        setLocationId(locations[0].id);
      }
    }
  }, [isOpen, locations, locationId]);

  const { data: services = [] } = useQuery({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service'),
    enabled: isOpen,
  });

  const {
    data: rawSlots,
    isLoading: isLoadingSlots,
    error: slotsError,
  } = useQuery({
    queryKey: ['slots', serviceId, scheduledDate, staffId],
    queryFn: () =>
      fetchApi(
        `/service/${serviceId}/slots?date=${scheduledDate}${staffId ? `&staffId=${encodeURIComponent(staffId)}` : ''}`,
      ),
    enabled: isOpen && !!serviceId && !!scheduledDate && !isCustomTime,
    retry: false,
    staleTime: 0,
  });
  // Booked slots stay out of the picker; the API lists them with available:false.
  const availableSlots = normalizeSlots(rawSlots).filter((s) => s.available);

  const refreshCalendar = () => {
    for (const key of ['visits', 'appointments', 'schedule-view', 'slots', 'customers', 'waitlist', 'waitlist-offers', 'waitlist-count'])
      queryClient.invalidateQueries({ queryKey: [key] });
  };

  const createMutation = useMutation({
    mutationFn: ({ path, body }: { path: string; body: AnyFixMe }) =>
      fetchApi(path, { method: 'POST', body: JSON.stringify(body) }),
  });

  const handleClose = () => {
    setName('');
    setAge('');
    setPhone('');
    setEmail('');
    setAccompanyingGuests(0);
    setLocationId('');
    setQueueId('');
    setServiceId('');
    setStaffId('');
    setResourceId('');
    setIsCustomTime(false);
    setScheduledDate('');
    setScheduledTime('');
    setNotes('');
    setRepeatSeries(false);
    setSeriesPreview(null);
    setIsBlockMode(false);
    savedCustomer.current = null;
    onClose();
  };

  /** A free time belongs to one day, service and person. Change those and it must be chosen again. */
  const dropChosenSlot = () => {
    if (!isCustomTime) setScheduledTime('');
    setSeriesPreview(null);
  };

  const branch = (Array.isArray(locations) ? locations : []).find((l: AnyFixMe) => l.id === locationId);
  const tz = locationZone(Array.isArray(locations) ? locations : [], locationId);

  const resolveScheduledRange = () => {
    const service = services.find((s: AnyFixMe) => s.id === serviceId);
    const duration = service?.expectedDuration || 15;
    let scheduledStart: Date;
    if (scheduledTime.includes('T')) {
      scheduledStart = new Date(scheduledTime);
    } else {
      scheduledStart = branchInstant(scheduledDate, scheduledTime, tz);
    }
    const scheduledEnd = new Date(scheduledStart.getTime() + duration * 60000);
    return { duration, scheduledStart, scheduledEnd };
  };

  const handlePreviewSeries = async () => {
    if (!locationId || !serviceId || !scheduledDate || !scheduledTime) {
      toast.error('Choose the branch, service, date and time first');
      return;
    }
    setIsPreviewingSeries(true);
    try {
      const { duration, scheduledStart } = resolveScheduledRange();
      const preview = await fetchApi<{
        total: number;
        conflicts: number;
        occurrences: Array<{ scheduledStart: string; available: boolean }>;
      }>('/appointment-series/preview', {
        method: 'POST',
        body: JSON.stringify({
          serviceId,
          locationId,
          ...(staffId ? { staffId } : {}),
          firstStart: scheduledStart.toISOString(),
          durationMins: duration,
          frequency: seriesFrequency,
          interval: seriesInterval,
          occurrences: seriesOccurrences,
          notes: notes || undefined,
        }),
      });
      setSeriesPreview(preview);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not preview recurring dates');
    } finally {
      setIsPreviewingSeries(false);
    }
  };

  const selectedService = services.find((s: AnyFixMe) => s.id === serviceId);
  const lines = (selectedService?.queues ?? []).filter(
    (q: AnyFixMe) => atBranch(q, locationId) && (!q.status || q.status === 'ACTIVE'),
  );
  const range = scheduledDate && scheduledTime && serviceId && locationId ? resolveScheduledRange() : null;
  const chosenStart = range && !Number.isNaN(range.scheduledStart.getTime()) ? range.scheduledStart : null;
  const chosenEnd = chosenStart ? range!.scheduledEnd : null;

  const does = (s: AnyFixMe) => !serviceId || !s.services?.length || s.services.some((x: AnyFixMe) => x.id === serviceId);
  const people = staff.filter((s) => s.id === staffId || (atBranch(s, locationId) && does(s)));
  const spaces = resources.filter((x) => x.id === resourceId || atBranch(x, locationId));
  const chosenPerson = staff.find((s) => s.id === staffId);
  const warnings = chosenStart
    ? bookingWarnings({ start: chosenStart, minutes: range!.duration, branch, person: chosenPerson })
    : [];
  if (waiting && chosenStart) {
    const early = waiting.windowStart && chosenStart < new Date(waiting.windowStart);
    const late = waiting.windowEnd && chosenEnd! > new Date(waiting.windowEnd);
    if (early || late) warnings.push(`${waiting.name} asked for ${waitingFor(waiting, tz)}.`);
  }
  const cannotDo = chosenPerson && !does(chosenPerson) ? chosenPerson.name : null;

  const flowSteps =
    selectedService?.template?.steps?.sort((a: AnyFixMe, b: AnyFixMe) => a.order - b.order) || [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locationId || !serviceId || !scheduledDate || !scheduledTime) return;
    if (!isBlockMode && !name) return;

    setIsSaving(true);
    try {
      const { duration, scheduledStart, scheduledEnd } = resolveScheduledRange();
      const customerId = isBlockMode || waiting ? undefined : await customerFor();
      const isSeries = !isBlockMode && repeatSeries;

      const res = await createMutation.mutateAsync(
        waiting
          ? {
              path: `/waitlist/${waiting.id}/book`,
              body: {
                scheduledStart: scheduledStart.toISOString(),
                scheduledEnd: scheduledEnd.toISOString(),
                ...(staffId ? { staffId } : {}),
                ...(resourceId ? { resourceId } : {}),
                notes: notes || undefined,
              },
            }
          : isSeries
          ? {
              path: '/appointment-series',
              body: {
                serviceId,
                locationId,
                customerId,
                ...(staffId ? { staffId } : {}),
                firstStart: scheduledStart.toISOString(),
                durationMins: duration,
                frequency: seriesFrequency,
                interval: seriesInterval,
                occurrences: seriesOccurrences,
                notes: notes || undefined,
              },
            }
          : {
              path: '/appointments',
              body: {
                customerId,
                locationId,
                ...(queueId ? { queueId } : {}),
                ...(staffId ? { staffId } : {}),
                ...(resourceId ? { resourceId } : {}),
                serviceId,
                customerNotes: notes,
                scheduledStart: scheduledStart.toISOString(),
                scheduledEnd: scheduledEnd.toISOString(),
                bookingSource: 'APPOINTMENT',
                status: isBlockMode ? 'BLOCKED' : 'CONFIRMED',
                accompanyingGuests: isBlockMode ? 0 : accompanyingGuests,
                ...(age && !isBlockMode ? { formData: { age } } : {}),
              },
            },
      );
      announce(res, scheduledStart, isSeries);
      refreshCalendar();
      handleClose();
    } catch (err: unknown) {
      // Someone else may have taken the time: offer what is free now.
      queryClient.invalidateQueries({ queryKey: ['slots'] });
      dropChosenSlot();
      toast.error(isBlockMode ? 'This time was not blocked' : 'The appointment was not booked', {
        description: err instanceof Error && err.message ? err.message : 'Please try again.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const putOnWaitlist = async () => {
    setIsSaving(true);
    try {
      await fetchApi('/waitlist', {
        method: 'POST',
        body: JSON.stringify({
          customerId: await customerFor(),
          serviceId,
          locationId,
          ...(staffId ? { staffId } : {}),
          // The day they asked for, so a cancellation then is offered to them.
          windowStart: branchInstant(scheduledDate, '00:00', tz).toISOString(),
          windowEnd: branchInstant(format(addDays(parseISO(scheduledDate), 1), 'yyyy-MM-dd'), '00:00', tz).toISOString(),
          notes: notes.trim() || undefined,
        }),
      });
      toast.success(`${name.trim()} is on the waitlist`, {
        description: 'Open the waitlist on the Schedule to give them a time.',
      });
      refreshCalendar();
      handleClose();
    } catch (err: unknown) {
      toast.error('Not added to the waitlist', {
        description: err instanceof Error && err.message ? err.message : 'Please try again.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  /** Say when it is, and take the calendar there. */
  const announce = (res: AnyFixMe, scheduledStart: Date, isSeries: boolean) => {
    const made: AnyFixMe[] = isSeries ? (res?.items ?? []).filter((i: AnyFixMe) => i.appointmentId) : [];
    if (isSeries && made.length === 0) {
      toast.error('None of these dates could be booked', { description: 'The time is taken on every one of them.' });
      return;
    }
    const id: string | null = (isSeries ? made[0].appointmentId : res?.id) ?? null;
    const start: string = isSeries ? made[0].scheduledStart : scheduledStart.toISOString();
    for (const each of isSeries ? made.map((i) => i.appointmentId) : [id]) markBookedHere(each);

    const shown = onCreated?.({ id, start, locationId }) ?? false;
    const when = bookedText(start, tz);
    const taken = isSeries ? (res?.skipped ?? 0) : 0;
    toast.success(
      isSeries
        ? `${made.length} appointments booked, the first on ${when}`
        : isBlockMode
          ? `Time blocked on ${when}`
          : `${name.trim()} is booked for ${when}`,
      {
        id: bookingToastId(id),
        duration: 8000,
        description: [
          taken ? `${taken} ${taken === 1 ? 'date was' : 'dates were'} already taken and skipped.` : '',
          [selectedService?.name, branch?.name].filter(Boolean).join(', '),
        ]
          .filter(Boolean)
          .join(' '),
        // Set even when not needed: the live note may have put its own button here first.
        action: shown
          ? undefined
          : {
              label: 'Show',
              onClick: () => router.push(bookingHref({ appointmentId: id, scheduledStart: start, locationId }, tz)),
            },
      },
    );
  };

  if (isOpen && plan.isAtTokenLimit) {
    return (
      <QuotaExhaustedModal
        type="tokens"
        isOpen={isOpen}
        onClose={onClose}
        usage={plan.usage.tokensToday}
        limit={plan.limits.maxTokens}
        planName={plan.planName}
      />
    );
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
      size="md"
      flush
    >
      <DialogHeader onClose={handleClose}>
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <DialogTitle>{waiting ? `Book ${waiting.name}` : 'New Appointment'}</DialogTitle>
            <DialogDescription>
              {waiting
                ? `From the waitlist. Asked for ${waitingFor(waiting, tz)}.`
                : 'Schedule a booking or block time on the calendar.'}
            </DialogDescription>
          </div>
          {!waiting && (<Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              handleClose();
              router.push('/dashboard/scan');
            }}
          >
            <QrCode className="size-3.5" /> Scan QR
          </Button>)}
        </div>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <DialogBody className="space-y-4">
          {!waiting && (<Tabs
            variant="pills"
            aria-label="Booking type"
            value={isBlockMode ? 'block' : 'appointment'}
            onChange={(val) => setIsBlockMode(val === 'block')}
            items={[
              { id: 'appointment', label: 'Appointment' },
              { id: 'block', label: 'Block Time' },
            ]}
          />)}

          {!isBlockMode && !waiting && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Field label="Name" required>
                  <Input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="John Doe"
                    required
                  />
                </Field>

                <Field label="Phone">
                  <div className="flex h-9 items-center overflow-hidden rounded-lg border border-input bg-surface-container-lowest px-3 transition-colors focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/25">
                    <PhoneInput
                      international
                      defaultCountry={countryForZone(branchZone) ?? defaultCountry}
                      value={phone}
                      onChange={(v: AnyFixMe) => setPhone(tidyPhone(v, countryForZone(branchZone) ?? defaultCountry))}
                      className="w-full text-sm text-on-surface"
                    />
                  </div>
                </Field>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <Field label="Email" className="sm:col-span-2">
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="john@example.com"
                  />
                </Field>

                <Field label="Age">
                  <Input
                    type="number"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="25"
                  />
                </Field>
              </div>

              <Field label="People with them">
                <Input
                  type="number"
                  min={0}
                  value={accompanyingGuests}
                  onChange={(e) => setAccompanyingGuests(parseInt(e.target.value, 10) || 0)}
                />
              </Field>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Location" required>
              <select
                value={locationId}
                onChange={(e) => {
                  setLocationId(e.target.value);
                  setQueueId('');
                  setServiceId('');
                  if (staffId && !atBranch(staff.find((s) => s.id === staffId), e.target.value)) setStaffId('');
                  if (resourceId && !atBranch(resources.find((x) => x.id === resourceId), e.target.value))
                    setResourceId('');
                  dropChosenSlot();
                }}
                className={cn(fieldBase, 'h-9 cursor-pointer')}
                required
                disabled={!!waiting}
              >
                <option value="">Select a location</option>
                {locations.map((l: AnyFixMe) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Service" required>
              <select
                value={serviceId}
                onChange={(e) => {
                  setServiceId(e.target.value);
                  setQueueId('');
                  dropChosenSlot();
                }}
                className={cn(fieldBase, 'h-9 cursor-pointer')}
                required
                disabled={!locationId || !!waiting}
              >
                <option value="">Select a service</option>
                {services
                  .filter((s: AnyFixMe) => !s.locationId || s.locationId === locationId)
                  .map((s: AnyFixMe) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.expectedDuration} min)
                    </option>
                  ))}
              </select>
            </Field>
          </div>

          {(people.length > 0 || spaces.length > 0) && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {people.length > 0 && (
                <Field label="With" hint={cannotDo ? `${cannotDo} is not set up for this service.` : undefined}>
                  <select
                    value={staffId}
                    onChange={(e) => {
                      setStaffId(e.target.value);
                      dropChosenSlot();
                    }}
                    className={cn(fieldBase, 'h-9 cursor-pointer')}
                  >
                    <option value="">Anyone</option>
                    {people.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              {spaces.length > 0 && (
                <Field label="Space">
                  <select
                    value={resourceId}
                    onChange={(e) => setResourceId(e.target.value)}
                    className={cn(fieldBase, 'h-9 cursor-pointer')}
                  >
                    <option value="">Any space</option>
                    {spaces.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
            </div>
          )}

          {serviceId && flowSteps.length > 0 && (
              <div className="rounded-xl border border-primary/20 bg-info-soft/40 p-3">
                <div className="mb-2 flex items-center gap-2">
                  <ListOrdered className="size-4 text-primary" />
                  <span className="text-xs font-semibold text-on-surface">
                    Service Flow: {flowSteps.length} step{flowSteps.length !== 1 ? 's' : ''}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {flowSteps.map((step: AnyFixMe, i: number) => (
                    <Badge key={step.id} tone={step.isOptional ? 'neutral' : 'info'} size="sm">
                      {i + 1}. {step.name}
                      {step.isOptional ? ' *' : ''}
                    </Badge>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] text-on-surface-variant">
                  * Optional steps can be skipped by the customer or staff
                </p>
              </div>
          )}

          {lines.length > 1 && !waiting && (
            <Field label="Line">
              <select
                value={queueId}
                onChange={(e) => setQueueId(e.target.value)}
                className={cn(fieldBase, 'h-9 cursor-pointer')}
              >
                <option value="">Any open line</option>
                {lines.map((q: AnyFixMe) => (
                  <option key={q.id} value={q.id}>
                    {q.name}
                  </option>
                ))}
              </select>
            </Field>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Date" required>
              <Input
                type="date"
                value={scheduledDate}
                onChange={(e) => {
                  setScheduledDate(e.target.value);
                  dropChosenSlot();
                }}
                required
              />
            </Field>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-on-surface">
                  Time<span className="ml-0.5 text-danger">*</span>
                </label>
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  className="h-5 px-0"
                  onClick={() => {
                    setIsCustomTime(!isCustomTime);
                    setScheduledTime('');
                  }}
                >
                  {isCustomTime ? 'View Slots' : 'Custom Time'}
                </Button>
              </div>

              {serviceId && scheduledDate && !isCustomTime ? (
                <div className="grid max-h-40 grid-cols-3 gap-1.5 overflow-y-auto pr-1">
                  {isLoadingSlots ? (
                    <p className="col-span-3 py-2 text-center text-xs text-on-surface-variant">
                      Loading slots...
                    </p>
                  ) : slotsError || availableSlots.length === 0 ? (
                    <p className="col-span-3 py-2 text-xs text-on-surface-variant">
                      {slotsError instanceof Error && slotsError.message
                        ? slotsError.message
                        : `No free times${staffId ? ` for ${people.find((s) => s.id === staffId)?.name ?? 'this person'}` : ''} on this day.`}{' '}
                      Pick another day, or enter a custom time.
                      {!slotsError && !waiting && !isBlockMode && name.trim() && locationId && (
                        <Button
                          type="button"
                          variant="link"
                          size="xs"
                          className="mt-1 block px-0"
                          disabled={isSaving}
                          onClick={putOnWaitlist}
                        >
                          Put {name.trim()} on the waitlist
                        </Button>
                      )}
                    </p>
                  ) : (
                    availableSlots.map(({ time: slot }) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setScheduledTime(slot)}
                        className={cn(
                          'cursor-pointer rounded-lg border px-2 py-1.5 text-xs font-medium tabular-nums transition-colors',
                          scheduledTime === slot
                            ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                            : 'border-border bg-surface-container-lowest text-on-surface hover:border-outline-variant',
                        )}
                      >
                        {formatBranchTime(slot, tz, { hour: '2-digit', minute: '2-digit' })}
                      </button>
                    ))
                  )}
                </div>
              ) : (
                <Input
                  type="time"
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                  required
                />
              )}
            </div>
          </div>

          {!isBlockMode && !waiting && (
            <div className="space-y-3 rounded-xl border border-border bg-surface-container-low p-3.5">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-xs font-semibold text-on-surface">
                  <Repeat className="size-4 text-primary" />
                  Repeat as recurring series
                </span>
                <Switch
                  checked={repeatSeries}
                  aria-label="Repeat as recurring series"
                  onCheckedChange={(checked) => {
                    setRepeatSeries(checked);
                    setSeriesPreview(null);
                  }}
                />
              </div>

              {repeatSeries && (
                <div className="space-y-3 border-t border-border pt-2.5">
                  <div className="grid grid-cols-3 gap-2">
                    <Field label="Frequency">
                      <select
                        value={seriesFrequency}
                        onChange={(e) => {
                          setSeriesFrequency(e.target.value as 'DAILY' | 'WEEKLY' | 'MONTHLY');
                          setSeriesPreview(null);
                        }}
                        className={cn(fieldBase, 'h-8 cursor-pointer px-2 text-xs')}
                      >
                        <option value="DAILY">Daily</option>
                        <option value="WEEKLY">Weekly</option>
                        <option value="MONTHLY">Monthly</option>
                      </select>
                    </Field>
                    <Field label="Every">
                      <Input
                        type="number"
                        min={1}
                        max={30}
                        value={seriesInterval}
                        onChange={(e) => {
                          setSeriesInterval(Math.max(1, Number(e.target.value) || 1));
                          setSeriesPreview(null);
                        }}
                        className="h-8 px-2.5 text-xs tabular-nums"
                      />
                    </Field>
                    <Field label="Occurrences">
                      <Input
                        type="number"
                        min={2}
                        max={60}
                        value={seriesOccurrences}
                        onChange={(e) => {
                          setSeriesOccurrences(
                            Math.min(60, Math.max(2, Number(e.target.value) || 2)),
                          );
                          setSeriesPreview(null);
                        }}
                        className="h-8 px-2.5 text-xs tabular-nums"
                      />
                    </Field>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="link"
                      size="xs"
                      onClick={handlePreviewSeries}
                      disabled={isPreviewingSeries}
                    >
                      {isPreviewingSeries ? 'Checking availability...' : 'Preview dates & conflicts'}
                    </Button>
                    {seriesPreview && (
                      <span className="text-xs font-medium tabular-nums text-on-surface-variant">
                        {seriesPreview.total - seriesPreview.conflicts}/{seriesPreview.total} slots
                        open
                      </span>
                    )}
                  </div>

                  {seriesPreview && seriesPreview.occurrences.length > 0 && (
                    <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
                      {seriesPreview.occurrences.map((occ, idx) => (
                        <span
                          key={idx}
                          className={cn(
                            'rounded-md border px-2 py-0.5 font-mono text-[11px]',
                            occ.available
                              ? 'border-success/30 bg-success-soft text-success'
                              : 'border-danger/30 bg-danger-soft text-danger line-through',
                          )}
                        >
                          {new Date(occ.scheduledStart).toLocaleDateString([], {
                            timeZone: tz,
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <Field label={isBlockMode ? 'Reason (Internal)' : 'Notes (Optional)'}>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder={isBlockMode ? 'e.g. Lunch break, Maintenance' : 'Optional notes...'}
            />
          </Field>
        </DialogBody>

        {chosenStart && (
          <div className="shrink-0 space-y-1 border-t border-border px-4 py-2.5 text-sm" aria-live="polite">
            <p className="text-on-surface">
              <span className="font-semibold">{bookedText(chosenStart, tz)}</span>
              {` to ${bookedText(chosenEnd!, tz).split(', ')[1]}`}
              {isOtherZone(tz, chosenStart) && (
                <span className="text-on-surface-variant">{`, ${zoneCity(tz)} time`}</span>
              )}
            </p>
            {warnings.map((w) => (
              <p key={w} className="flex items-start gap-1.5 text-xs text-warning">
                <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
                <span>
                  {w} You can still {isBlockMode ? 'block' : 'book'} it.
                </span>
              </p>
            ))}
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={
              isSaving ||
              !locationId ||
              !serviceId ||
              (!isBlockMode && !name) ||
              !scheduledDate ||
              !scheduledTime
            }
            loading={isSaving}
          >
            {isSaving
              ? 'Saving...'
              : waiting
                ? 'Book this time'
                : isBlockMode
                ? 'Block this time'
                : repeatSeries
                  ? `Create ${seriesOccurrences} Appointments`
                  : 'Create Appointment'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
