import React, { useState } from 'react';
import { addDays, format, parseISO } from 'date-fns';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import PhoneInput from 'react-phone-number-input';
import { toast } from 'sonner';
import { Button, Dialog, DialogDescription, DialogTitle, Field, Input, fieldBase } from '@/components/ui';
import { fetchApi } from '@/lib/api';
import { branchInstant, locationZone } from '@/lib/branch-time';
import { countryForZone } from '@/lib/country-codes';
import { tidyPhone } from '@/lib/tidy-phone';
import { cn } from '@/lib/utils';

interface WaitlistAddDialogProps {
  onClose: () => void;
  locations: AnyFixMe[];
  staff: AnyFixMe[];
  activeLocationId: string | null;
}

/** Puts a customer on the list of people waiting for a time. */
export function WaitlistAddDialog({ onClose, locations, staff, activeLocationId }: WaitlistAddDialogProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [locationId, setLocationId] = useState(() =>
    activeLocationId && activeLocationId !== 'all' ? activeLocationId : locations.length === 1 ? locations[0].id : '',
  );
  const [serviceId, setServiceId] = useState('');
  const [staffId, setStaffId] = useState('');
  const [from, setFrom] = useState('');
  const [until, setUntil] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  // Trying again must not add the same person twice.
  const [saved, setSaved] = useState<{ key: string; id: string } | null>(null);

  const { data: allServices = [] } = useQuery<AnyFixMe[]>({
    queryKey: ['services'],
    queryFn: async () => (await fetchApi<AnyFixMe[]>('/service')) ?? [],
  });
  const services = allServices.filter(
    (s) => s.allowAppointments !== false && !s.isArchived && (!s.locationId || s.locationId === locationId),
  );
  const people = staff.filter(
    (s) =>
      (!s.locationId || s.locationId === locationId) &&
      (!s.services?.length || s.services.some((x: AnyFixMe) => x.id === serviceId)),
  );
  const zone = locationZone(locations, locationId);
  const country = countryForZone(zone) ?? 'ZA';
  const badDates = Boolean(from && until && until < from);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !locationId || !serviceId || badDates) return;
    setSaving(true);
    try {
      const details = { name: name.trim(), phone: phone || undefined };
      const key = JSON.stringify(details);
      let customerId = saved?.key === key ? saved.id : null;
      if (!customerId) {
        customerId = (await fetchApi<{ id: string }>('/customer', { method: 'POST', body: key }))!.id;
        setSaved({ key, id: customerId });
      }
      await fetchApi('/waitlist', {
        method: 'POST',
        body: JSON.stringify({
          customerId,
          locationId,
          serviceId,
          ...(staffId ? { staffId } : {}),
          ...(from ? { windowStart: branchInstant(from, '00:00', zone).toISOString() } : {}),
          // All of the last day counts.
          ...(until
            ? { windowEnd: branchInstant(format(addDays(parseISO(until), 1), 'yyyy-MM-dd'), '00:00', zone).toISOString() }
            : {}),
          notes: notes.trim() || undefined,
        }),
      });
      for (const k of ['waitlist', 'waitlist-count', 'customers']) void queryClient.invalidateQueries({ queryKey: [k] });
      toast.success(`${name.trim()} is on the waitlist`);
      onClose();
    } catch (err) {
      toast.error('Not added to the waitlist', {
        description: err instanceof Error && err.message ? err.message : 'Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  const select = cn(fieldBase, 'h-9 cursor-pointer');
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} className="max-w-md">
      <form className="space-y-4" onSubmit={submit}>
        <div className="space-y-1">
          <DialogTitle>Add to waitlist</DialogTitle>
          <DialogDescription>For a customer who wants a time that is not free yet.</DialogDescription>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Name" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
          </Field>
          <Field label="Phone">
            <div className="flex h-9 items-center overflow-hidden rounded-lg border border-input bg-surface-container-lowest px-3 transition-colors focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/25">
              <PhoneInput
                international
                defaultCountry={country as AnyFixMe}
                value={phone}
                onChange={(v: AnyFixMe) => setPhone(tidyPhone(v, country as AnyFixMe))}
                className="w-full text-sm text-on-surface"
              />
            </div>
          </Field>
          {locations.length > 1 && (
            <Field label="Location" required>
              <select
                value={locationId}
                onChange={(e) => {
                  setLocationId(e.target.value);
                  setServiceId('');
                  setStaffId('');
                }}
                className={select}
                required
              >
                <option value="">Select a location</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Service" required>
            <select
              value={serviceId}
              onChange={(e) => {
                setServiceId(e.target.value);
                setStaffId('');
              }}
              className={select}
              required
              disabled={!locationId}
            >
              <option value="">Select a service</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          {serviceId && people.length > 0 && (
            <Field label="With">
              <select value={staffId} onChange={(e) => setStaffId(e.target.value)} className={select}>
                <option value="">Anyone</option>
                {people.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="From">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="Until" error={badDates ? 'Choose a day after the first' : undefined}>
            <Input type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
          </Field>
        </div>
        <p className="-mt-2 text-xs text-on-surface-variant">Leave the dates empty when any day is fine.</p>

        <Field label="Notes">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Prefers mornings" maxLength={300} />
        </Field>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" loading={saving} disabled={!name.trim() || !locationId || !serviceId || badDates}>
            Add to waitlist
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
