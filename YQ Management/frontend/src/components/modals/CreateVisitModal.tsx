import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Info,
  ListOrdered,
  Loader2,
  MapPin,
  QrCode,
  Sparkles,
  User,
  Users,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useRouter } from 'next/router';
import { format } from 'date-fns';
import { fetchApi } from '../../lib/api';
import { cn } from '@/lib/utils';
import { useAuth } from '../AuthContext';
import PhoneInput from '../PhoneInput';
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
  Notice,
  Tabs,
  Textarea,
  fieldBase,
} from '../ui';
import { branchInstant, formatBranchTime, locationZone } from '@/lib/branch-time';
import { countryForZone } from '../../lib/country-codes';
import { useBranchZone } from '@/hooks/useBranchZone';
import type { Country } from 'react-phone-number-input';

interface CreateVisitModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultLocationId?: string;
  initialMode?: 'walkin' | 'appointment';
  /** Prefill from a link such as the Inbox's `?new=true&name=&phone=`. */
  initialName?: string;
  initialPhone?: string;
}

const formatSlotDisplay = (slot: AnyFixMe, tz?: string): string => {
  if (!slot) return '';
  if (typeof slot === 'string') {
    if (slot.includes('T')) {
      try {
        return formatBranchTime(slot, tz);
      } catch {
        return slot;
      }
    }
    return slot;
  }
  if (slot.displayTime) return slot.displayTime;
  if (slot.localTime) {
    const parts = slot.localTime.split(':');
    if (parts.length >= 2) {
      const hour = parseInt(parts[0], 10);
      const ampm = hour >= 12 ? 'PM' : 'AM';
      const h12 = hour % 12 || 12;
      return `${h12}:${parts[1]} ${ampm}`;
    }
    return slot.localTime;
  }
  const raw = slot.time || slot.start;
  if (raw && typeof raw === 'string' && raw.includes('T')) {
    try {
      return formatBranchTime(raw, tz);
    } catch {
      return raw;
    }
  }
  return slot.time || 'Slot';
};

export function CreateVisitModal({
  isOpen,
  onClose,
  defaultLocationId,
  initialMode = 'walkin',
  initialName = '',
  initialPhone = '',
}: CreateVisitModalProps) {
  const router = useRouter();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [bookingModeChoice, setBookingMode] = useState<'walkin' | 'appointment'>(initialMode);
  // Express walk-in shows Name, Service and Phone; "More details" opens the full form.
  const [showMore, setShowMore] = useState(initialMode === 'appointment');
  const bookingMode = showMore ? bookingModeChoice : 'walkin';
  const [name, setName] = useState(initialName);
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [phone, setPhone] = useState(initialPhone);
  const [email, setEmail] = useState('');

  const [locationId, setLocationId] = useState(
    defaultLocationId && defaultLocationId !== 'all' ? defaultLocationId : '',
  );
  const branchZone = useBranchZone(locationId);
  const [serviceId, setServiceId] = useState('');
  const [queueId, setQueueId] = useState('');
  const [accompanyingGuests, setAccompanyingGuests] = useState('0');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState('0');

  const [scheduledDate, setScheduledDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [scheduledTime, setScheduledTime] = useState('');
  const [isCustomTime, setIsCustomTime] = useState(false);

  // Reset the mode and prefill each time the dialog opens (state adjusted during render).
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setBookingMode(initialMode);
      setShowMore(initialMode === 'appointment');
      if (initialName) setName(initialName);
      if (initialPhone) setPhone(initialPhone);
    }
  }

  const { data: allLocations = [] } = useQuery({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location'),
    enabled: isOpen,
  });

  const { data: allServices = [] } = useQuery({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service'),
    enabled: isOpen,
  });

  const { data: rawLocationQueues = [] } = useQuery({
    queryKey: ['queues-for-location', locationId],
    queryFn: () => fetchApi(`/queue?locationId=${locationId}`),
    enabled: isOpen && !!locationId,
  });

  const { data: serviceFlow } = useQuery({
    queryKey: ['service-flow-preview', serviceId],
    queryFn: () => fetchApi(`/service-flows/by-service/${serviceId}`),
    enabled: isOpen && !!serviceId,
    retry: false,
  });

  const { data: rawAvailableSlots = [], isLoading: isLoadingSlots } = useQuery({
    queryKey: ['available-slots', serviceId, scheduledDate],
    queryFn: () => {
      if (!serviceId || !scheduledDate) return Promise.resolve([]);
      return fetchApi(`/service/${serviceId}/slots?date=${scheduledDate}`);
    },
    enabled: isOpen && bookingMode === 'appointment' && !!serviceId && !!scheduledDate,
  });

  const availableSlots = Array.isArray(rawAvailableSlots) ? rawAvailableSlots : [];
  const locationQueues = Array.isArray(rawLocationQueues) ? rawLocationQueues : [];

  const isAdmin =
    user?.role === 'SUPER_ADMIN' || user?.role === 'OWNER' || user?.role === 'ADMIN';

  const safeAllLocations = Array.isArray(allLocations) ? allLocations : [];
  const safeAllServices = Array.isArray(allServices) ? allServices : [];
  const tz = locationZone(safeAllLocations, locationId);

  const locations = isAdmin
    ? safeAllLocations
    : safeAllLocations.filter((l: AnyFixMe) => user?.allowedLocationIds?.includes(l.id));

  const services = (
    isAdmin
      ? safeAllServices
      : safeAllServices.filter((s: AnyFixMe) => user?.allowedServiceIds?.includes(s.id))
  ).filter((s: AnyFixMe) => !s.locationId || !locationId || s.locationId === locationId);

  if (isOpen && !locationId && locations.length > 0) {
    setLocationId(locations[0].id);
  }

  const relevantQueues = locationQueues.filter(
    (q: AnyFixMe) => !serviceId || q.services?.some((s: AnyFixMe) => s.id === serviceId),
  );

  const quickDates = useMemo(() => {
    const today = new Date();
    const d1 = new Date(today);
    d1.setDate(today.getDate() + 1);
    const d2 = new Date(today);
    d2.setDate(today.getDate() + 2);
    const d3 = new Date(today);
    d3.setDate(today.getDate() + 3);

    return [
      { label: 'Today', date: format(today, 'yyyy-MM-dd') },
      { label: 'Tomorrow', date: format(d1, 'yyyy-MM-dd') },
      { label: format(d2, 'EEE d MMM'), date: format(d2, 'yyyy-MM-dd') },
      { label: format(d3, 'EEE d MMM'), date: format(d3, 'yyyy-MM-dd') },
    ];
  }, []);

  const walkInMutation = useMutation({
    mutationFn: (data: AnyFixMe) =>
      fetchApi('/visits/staff-walkin', { method: 'POST', body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visits'] });
      queryClient.invalidateQueries({ queryKey: ['service-desk'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      toast.success('Walk-in created and added to live queue');
      handleClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Failed to create walk-in'),
  });

  const appointmentMutation = useMutation({
    mutationFn: async (payload: AnyFixMe) => {
      let customerId: string | undefined;
      try {
        const custRes = await fetchApi('/customer', {
          method: 'POST',
          body: JSON.stringify({
            name: payload.name,
            phone: payload.phone || undefined,
            email: payload.email || undefined,
            notes: payload.notes || undefined,
          }),
        });
        customerId = custRes.id;
      } catch {
        /* proceed if customer already exists or failover */
      }

      return fetchApi('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          customerId,
          customerName: payload.name,
          phone: payload.phone || undefined,
          email: payload.email || undefined,
          serviceId: payload.serviceId,
          locationId: payload.locationId,
          queueId: payload.queueId || undefined,
          scheduledStart: payload.scheduledStart,
          scheduledEnd: payload.scheduledEnd,
          customerNotes: payload.notes || undefined,
          accompanyingGuests: payload.accompanyingGuests,
          bookingSource: 'RECEPTION',
          status: 'CONFIRMED',
          formData: {
            age: payload.age || undefined,
            gender: payload.gender || undefined,
          },
        }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visits'] });
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      queryClient.invalidateQueries({ queryKey: ['schedule-view'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      toast.success('Appointment booked successfully');
      handleClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Failed to book appointment'),
  });

  const handleClose = () => {
    setName('');
    setAge('');
    setGender('');
    setPhone('');
    setEmail('');
    setLocationId(defaultLocationId && defaultLocationId !== 'all' ? defaultLocationId : '');
    setServiceId('');
    setQueueId('');
    setAccompanyingGuests('0');
    setNotes('');
    setPriority('0');
    setScheduledDate(format(new Date(), 'yyyy-MM-dd'));
    setScheduledTime('');
    setIsCustomTime(false);
    setShowMore(initialMode === 'appointment');
    onClose();
  };

  const handleLocationChange = (v: string) => {
    setLocationId(v);
    setServiceId('');
    setQueueId('');
    setScheduledTime('');
  };

  // Express picks the service from every allowed branch, then follows its branch.
  const expressServices = (
    isAdmin
      ? safeAllServices
      : safeAllServices.filter((s: AnyFixMe) => user?.allowedServiceIds?.includes(s.id))
  ).filter(
    (s: AnyFixMe) =>
      !s.isArchived &&
      (!defaultLocationId || defaultLocationId === 'all' || !s.locationId || s.locationId === defaultLocationId),
  );
  const branchName = (id?: string) => locations.find((l: AnyFixMe) => l.id === id)?.name;
  const handleExpressService = (v: string) => {
    const svc = safeAllServices.find((s: AnyFixMe) => s.id === v);
    if (svc?.locationId && svc.locationId !== locationId) setLocationId(svc.locationId);
    setServiceId(v);
    setQueueId('');
  };

  const handleServiceChange = (v: string) => {
    setServiceId(v);
    setQueueId('');
    setScheduledTime('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !locationId || !serviceId) return;

    if (bookingMode === 'walkin') {
      const pNum = parseInt(priority, 10) || 0;
      const acuity = pNum >= 1000 ? 1 : pNum >= 500 ? 2 : pNum >= 100 ? 3 : pNum >= 10 ? 4 : 5;
      walkInMutation.mutate({
        customerName: name.trim(),
        phone: phone || undefined,
        email: email || undefined,
        age: age ? parseInt(age, 10) : undefined,
        gender: gender || undefined,
        locationId,
        serviceId,
        queueId: queueId || undefined,
        accompanyingGuests: parseInt(accompanyingGuests, 10) || 0,
        notes: notes || undefined,
        priority: pNum,
        metadata: {
          acuityLevel: acuity,
          triageLabel:
            pNum >= 1000
              ? 'ESI 1: RESUSCITATION'
              : pNum >= 500
                ? 'ESI 2: EMERGENT'
                : pNum >= 100
                  ? 'ESI 3: URGENT'
                  : pNum >= 10
                    ? 'PRIORITY'
                    : 'ROUTINE',
        },
      });
    } else {
      if (!scheduledDate || !scheduledTime) {
        toast.error('Please select an appointment date and time slot.');
        return;
      }

      const selectedService = services.find((s: AnyFixMe) => s.id === serviceId);
      const durationMins = selectedService?.expectedDuration || 30;

      let scheduledStart: Date;
      if (scheduledTime.includes('T')) {
        scheduledStart = new Date(scheduledTime);
      } else {
        scheduledStart = branchInstant(scheduledDate, scheduledTime, tz);
      }
      const scheduledEnd = new Date(scheduledStart.getTime() + durationMins * 60000);

      appointmentMutation.mutate({
        name: name.trim(),
        phone: phone || undefined,
        email: email || undefined,
        age: age ? parseInt(age, 10) : undefined,
        gender: gender || undefined,
        locationId,
        serviceId,
        queueId: queueId || undefined,
        scheduledStart: scheduledStart.toISOString(),
        scheduledEnd: scheduledEnd.toISOString(),
        accompanyingGuests: parseInt(accompanyingGuests, 10) || 0,
        notes: notes || undefined,
      });
    }
  };

  const flowSteps: AnyFixMe[] = serviceFlow?.steps || [];
  const isSubmitting = walkInMutation.isPending || appointmentMutation.isPending;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isSubmitting) handleClose();
      }}
      size="lg"
      flush
    >
      <DialogHeader onClose={handleClose}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-info-soft text-primary">
            <Sparkles className="size-4" />
          </div>
          <div>
            <DialogTitle>{showMore ? 'New visit' : 'New walk-in'}</DialogTitle>
            <DialogDescription>
              {showMore ? 'Add someone to the line now or book a time.' : 'Three fields and they are in the line.'}
            </DialogDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              handleClose();
              router.push('/dashboard/scan');
            }}
          >
            <QrCode className="size-3.5" /> Scan QR
          </Button>
        </div>
      </DialogHeader>

      {showMore && (
        <div className="shrink-0 border-b border-border bg-surface-container-low px-5 py-2.5">
        <Tabs
          variant="pills"
          aria-label="Visit mode"
          value={bookingMode}
          onChange={setBookingMode}
          items={[
            {
              id: 'walkin',
              label: 'Live Walk-in (Queue Slot)',
              icon: <Users className="size-3.5" />,
            },
            {
              id: 'appointment',
              label: 'Book Appointment (Slot Select)',
              icon: <Calendar className="size-3.5" />,
            },
          ]}
        />
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {!showMore ? (
          <DialogBody className="space-y-4">
            <Field label="Name" required>
              <Input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoFocus
                placeholder="e.g. John Doe"
                className="text-base sm:text-sm"
              />
            </Field>
            <Field label="Service" required>
              <select
                value={serviceId}
                onChange={(e) => handleExpressService(e.target.value)}
                required
                className={cn(fieldBase, 'h-11 cursor-pointer text-base sm:h-9 sm:text-sm')}
              >
                <option value="">Choose a service...</option>
                {expressServices.map((s: AnyFixMe) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {locations.length > 1 && branchName(s.locationId) ? ` · ${branchName(s.locationId)}` : ''}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Phone" hint="Optional. Sends WhatsApp updates.">
              <div className="flex h-11 items-center overflow-hidden rounded-lg border border-input bg-surface-container-lowest px-3 transition-colors focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/25 sm:h-9">
                <PhoneInput
                  defaultCountry={countryForZone(branchZone) as Country | undefined}
                  value={phone}
                  onChange={setPhone}
                  placeholder="+1 234 567 8900"
                  className="w-full text-sm text-on-surface"
                />
              </div>
            </Field>
            <button
              type="button"
              onClick={() => setShowMore(true)}
              className="min-h-11 cursor-pointer text-sm font-semibold text-primary hover:underline"
            >
              + More details (book for later, priority, party size, notes)
            </button>
          </DialogBody>
        ) : (
        <DialogBody className="space-y-5">
          <section className="space-y-3.5">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant">
              <User className="size-3.5 text-primary" />
              Customer Details
            </h4>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Field label="Full Name" required>
                <Input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="e.g. John Doe"
                />
              </Field>

              <Field label="Phone" hint="Used for WhatsApp status updates">
                <div className="flex h-9 items-center overflow-hidden rounded-lg border border-input bg-surface-container-lowest px-3 transition-colors focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/25">
                  <PhoneInput
                  defaultCountry={countryForZone(branchZone) as Country | undefined}
                    value={phone}
                    onChange={setPhone}
                    placeholder="+1 234 567 8900"
                    className="w-full text-sm text-on-surface"
                  />
                </div>
              </Field>

              <Field label="Email Address">
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="john@example.com"
                />
              </Field>

              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Age">
                  <Input
                    type="number"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="e.g. 30"
                    min={0}
                    max={150}
                  />
                </Field>
                <Field label="Gender">
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className={cn(fieldBase, 'h-9 cursor-pointer')}
                  >
                    <option value="">Select...</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </Field>
              </div>
            </div>
          </section>

          <div className="border-t border-border" />

          <section className="space-y-3.5">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant">
              <Briefcase className="size-3.5 text-primary" />
              Service Selection
            </h4>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Field
                label={
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3 text-on-surface-variant" /> Location
                  </span>
                }
                required
              >
                <select
                  value={locationId}
                  onChange={(e) => handleLocationChange(e.target.value)}
                  required
                  className={cn(fieldBase, 'h-9 cursor-pointer')}
                >
                  <option value="">Select location...</option>
                  {locations.map((l: AnyFixMe) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </Field>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-1 text-xs font-medium text-on-surface">
                    <Briefcase className="size-3 text-on-surface-variant" /> Service{' '}
                    <span className="text-danger">*</span>
                  </label>
                  {serviceId && (
                    <Badge tone="info" size="sm">
                      {services.find((s: AnyFixMe) => s.id === serviceId)?.expectedDuration || 15}{' '}
                      mins
                    </Badge>
                  )}
                </div>
                <select
                  value={serviceId}
                  onChange={(e) => handleServiceChange(e.target.value)}
                  required
                  disabled={!locationId}
                  className={cn(fieldBase, 'h-9 cursor-pointer')}
                >
                  <option value="">Select service...</option>
                  {services.map((s: AnyFixMe) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.expectedDuration || 15} min)
                    </option>
                  ))}
                </select>
              </div>

              {bookingMode === 'walkin' ? (
                relevantQueues.length > 1 && (
                  <Field
                    label="Queue"
                    hint="Auto-assigned if left unset."
                    className="sm:col-span-2"
                  >
                    <select
                      value={queueId}
                      onChange={(e) => setQueueId(e.target.value)}
                      className={cn(fieldBase, 'h-9 cursor-pointer')}
                    >
                      <option value="">Auto-assign to open queue</option>
                      {relevantQueues.map((q: AnyFixMe) => (
                        <option key={q.id} value={q.id}>
                          {q.name} ({q.status})
                        </option>
                      ))}
                    </select>
                  </Field>
                )
              ) : (
                <div className="space-y-4 rounded-xl border border-border bg-surface-container-low p-4 sm:col-span-2">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <Field
                        label={
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="size-3" /> Appointment Date
                          </span>
                        }
                        required
                      >
                        <Input
                          type="date"
                          value={scheduledDate}
                          min={format(new Date(), 'yyyy-MM-dd')}
                          onChange={(e) => {
                            setScheduledDate(e.target.value);
                            setScheduledTime('');
                          }}
                          required
                        />
                      </Field>

                      <div className="mt-2 flex flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar">
                        <span className="shrink-0 text-[11px] text-on-surface-variant">Quick:</span>
                        {quickDates.map((qd) => (
                          <Button
                            key={qd.label}
                            type="button"
                            size="xs"
                            className="h-7 shrink-0 whitespace-nowrap px-2 text-[11px]"
                            variant={scheduledDate === qd.date ? 'default' : 'outline'}
                            onClick={() => {
                              setScheduledDate(qd.date);
                              setScheduledTime('');
                            }}
                          >
                            {qd.label}
                          </Button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="inline-flex items-center gap-1 text-xs font-medium text-on-surface">
                          <Clock className="size-3 text-on-surface-variant" /> Time Slot{' '}
                          <span className="text-danger">*</span>
                        </label>
                        <Button
                          type="button"
                          variant="link"
                          size="xs"
                          onClick={() => {
                            setIsCustomTime(!isCustomTime);
                            setScheduledTime('');
                          }}
                        >
                          {isCustomTime ? 'Use slot grid' : 'Set custom time'}
                        </Button>
                      </div>

                      {isCustomTime ? (
                        <Input
                          type="time"
                          value={scheduledTime}
                          onChange={(e) => setScheduledTime(e.target.value)}
                          required
                        />
                      ) : (
                        <div className="flex h-9 items-center rounded-lg border border-border bg-card px-3 text-xs text-on-surface-variant">
                          {scheduledTime ? (
                            <span className="flex items-center gap-1.5 font-medium text-primary">
                              <CheckCircle2 className="size-3.5" />
                              Selected: {formatSlotDisplay(scheduledTime, tz)}
                            </span>
                          ) : (
                            <span>Select an available time slot below</span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {!isCustomTime && (
                    <div className="border-t border-border pt-3">
                      <div className="mb-2.5 flex items-center justify-between text-xs text-on-surface-variant">
                        <span>
                          Available Time Slots for{' '}
                          <strong className="text-on-surface">
                            {new Date(`${scheduledDate}T00:00:00`).toLocaleDateString([], {
                              weekday: 'short',
                              month: 'short',
                              day: 'numeric',
                            })}
                          </strong>
                        </span>
                        {isLoadingSlots && (
                          <span className="flex items-center gap-1 text-[11px]">
                            <Loader2 className="size-3 animate-spin" /> Checking optimizer...
                          </span>
                        )}
                      </div>

                      {!serviceId ? (
                        <div className="rounded-xl border border-dashed border-border bg-card py-6 text-center text-xs text-on-surface-variant">
                          Select a service above to view available appointment slots.
                        </div>
                      ) : isLoadingSlots ? (
                        <div className="flex flex-col items-center justify-center gap-2 py-8 text-xs text-on-surface-variant">
                          <Loader2 className="size-5 animate-spin text-primary" />
                          Calculating slot availability...
                        </div>
                      ) : availableSlots.length === 0 ? (
                        <Notice tone="warning" className="text-xs">
                          No slots available on this date or service hours are closed.{' '}
                          <button
                            type="button"
                            onClick={() => setIsCustomTime(true)}
                            className="ml-1 font-semibold underline"
                          >
                            Set custom time
                          </button>
                        </Notice>
                      ) : (
                        <div className="space-y-2.5">
                          <div className="grid max-h-48 grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-5">
                            {availableSlots.map((slot: AnyFixMe, idx: number) => {
                              const isAvail = slot.available !== false;
                              const timeLabel = formatSlotDisplay(slot, tz);
                              const slotVal = slot.time || slot.start || slot.localTime || slot;
                              const isSelected =
                                scheduledTime === slotVal ||
                                scheduledTime === slot.time ||
                                scheduledTime === slot.start;

                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  disabled={!isAvail}
                                  onClick={() => setScheduledTime(slotVal)}
                                  className={cn(
                                    'flex cursor-pointer flex-col items-center justify-center rounded-lg border px-2 py-2 text-center text-xs font-medium transition-colors',
                                    isSelected
                                      ? 'border-primary bg-primary text-white shadow-xs'
                                      : isAvail
                                        ? 'border-border bg-card text-on-surface hover:border-primary hover:text-primary'
                                        : 'cursor-not-allowed border-transparent bg-surface-container text-on-surface-variant line-through opacity-45',
                                  )}
                                >
                                  <span className="font-mono text-xs tabular-nums">
                                    {timeLabel}
                                  </span>
                                  {!isAvail && (
                                    <span className="text-[10px] font-normal">Booked</span>
                                  )}
                                </button>
                              );
                            })}
                          </div>

                          {scheduledTime && (
                            <Notice tone="success" icon={<CheckCircle2 />} className="text-xs">
                              Confirmed: <strong>{formatSlotDisplay(scheduledTime, tz)}</strong> for{' '}
                              {services.find((s: AnyFixMe) => s.id === serviceId)?.name || 'Service'}{' '}
                              on{' '}
                              {new Date(`${scheduledDate}T00:00:00`).toLocaleDateString([], {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                              })}
                            </Notice>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {bookingMode === 'walkin' &&
              serviceId &&
              (flowSteps.length > 0 ? (
                <div className="rounded-xl border border-primary/20 bg-info-soft/40 p-3">
                  <div className="mb-2 flex items-center gap-2">
                    <ListOrdered className="size-4 text-primary" />
                    <span className="text-xs font-semibold text-on-surface">
                      Execution Flow: {flowSteps.length} step{flowSteps.length !== 1 ? 's' : ''}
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
                </div>
              ) : (
                <Notice tone="neutral" icon={<Info />} className="text-xs">
                  Single stage service queue.
                </Notice>
              ))}
          </section>

          <div className="border-t border-border" />

          <section className="space-y-3.5">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant">
              <ListOrdered className="size-3.5 text-primary" />
              Visit Details &amp; Notes
            </h4>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Field
                label={
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3 text-on-surface-variant" /> Accompanying Guests
                  </span>
                }
              >
                <Input
                  type="number"
                  value={accompanyingGuests}
                  onChange={(e) => setAccompanyingGuests(e.target.value)}
                  min={0}
                  max={50}
                />
              </Field>

              {bookingMode === 'walkin' && (
                <Field label="Priority & Triage Level">
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className={cn(fieldBase, 'h-9 cursor-pointer')}
                  >
                    <option value="0">Standard / Routine (Normal)</option>
                    <option value="10">Elevated / Priority (ESI 4)</option>
                    <option value="100">Urgent Care (ESI 3)</option>
                    <option value="500">Emergent / Very Urgent (ESI 2)</option>
                    <option value="1000">Resuscitation / Immediate (ESI 1)</option>
                  </select>
                </Field>
              )}

              <Field
                label="Internal Staff Notes"
                hint="Not visible to customer"
                className="sm:col-span-2"
              >
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="e.g. Wheelchair assistance required, returning customer..."
                />
              </Field>
            </div>
          </section>
        </DialogBody>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={
              isSubmitting ||
              !name.trim() ||
              !locationId ||
              !serviceId ||
              (bookingMode === 'appointment' && (!scheduledDate || !scheduledTime))
            }
            loading={isSubmitting}
          >
            {isSubmitting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : bookingMode === 'walkin' ? (
              <>
                <Users className="size-4" /> {showMore ? 'Add to Live Queue' : 'Add to Waiting'}
              </>
            ) : (
              <>
                <CalendarCheck className="size-4" /> Confirm Appointment
              </>
            )}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
