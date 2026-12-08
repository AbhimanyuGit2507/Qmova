import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  MapPin,
  Trash2,
  User as UserIcon,
  Zap,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { cn } from '@/lib/utils';
import PhoneInput from '../PhoneInput';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Textarea,
  fieldBase,
} from '../ui';

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;
const DAY_LABELS: Record<string, string> = {
  MONDAY: 'Mon',
  TUESDAY: 'Tue',
  WEDNESDAY: 'Wed',
  THURSDAY: 'Thu',
  FRIDAY: 'Fri',
  SATURDAY: 'Sat',
  SUNDAY: 'Sun',
};

const COLOR_PRESETS = [
  '#0284C7',
  '#7C3AED',
  '#DC2626',
  '#D97706',
  '#059669',
  '#DB2777',
  '#0891B2',
  '#4F46E5',
  '#65A30D',
  '#9333EA',
];

const DEFAULT_SCHEDULE = DAYS.map((day) => ({
  day,
  startTime: '09:00',
  endTime: '17:00',
  enabled: day !== 'SATURDAY' && day !== 'SUNDAY',
}));

interface ProviderModalProps {
  isOpen: boolean;
  onClose: () => void;
  provider?: AnyFixMe;
}

export function ProviderModal({ isOpen, onClose, provider }: ProviderModalProps) {
  const queryClient = useQueryClient();
  const isEditing = !!provider;

  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState('');
  const [color, setColor] = useState('#0284C7');
  const [locationId, setLocationId] = useState('');
  const [linkedUserId, setLinkedUserId] = useState('');
  const [status, setStatus] = useState('ACTIVE');
  const [capacity, setCapacity] = useState(1);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [skills, setSkills] = useState('');
  const [schedule, setSchedule] = useState(DEFAULT_SCHEDULE);
  const [deskToken, setDeskToken] = useState<string | null>(null);
  const [generatingToken, setGeneratingToken] = useState(false);
  const [revokingToken, setRevokingToken] = useState(false);

  const { data: locations = [] } = useQuery({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location'),
    enabled: isOpen,
  });

  const { data: services = [] } = useQuery({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service'),
    enabled: isOpen,
  });

  const { data: members = [] } = useQuery({
    queryKey: ['staff'],
    queryFn: () => fetchApi('/users'),
    enabled: isOpen,
  });

  useEffect(() => {
    if (provider) {
      setName(provider.name || '');
      setTitle(provider.title || '');
      setEmail(provider.email || '');
      setPhone(provider.phone || '');
      setBio(provider.bio || '');
      setColor(provider.color || '#0284C7');
      setLocationId(provider.locationId || '');
      setLinkedUserId(provider.userId || '');
      setStatus(provider.status || 'ACTIVE');
      setCapacity(provider.capacity ?? 1);
      setSelectedServiceIds(provider.services?.map((s: AnyFixMe) => s.id) || []);
      setSkills(provider.skills?.join(', ') || '');
      setDeskToken(provider.deskToken || null);
      if (provider.weeklySchedule && Array.isArray(provider.weeklySchedule)) {
        setSchedule(provider.weeklySchedule);
      }
    }
  }, [provider]);

  const mutation = useMutation({
    mutationFn: (data: AnyFixMe) =>
      isEditing
        ? fetchApi(`/staff/${provider.id}`, { method: 'PATCH', body: JSON.stringify(data) })
        : fetchApi('/staff', { method: 'POST', body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staffList'] });
      toast.success(isEditing ? 'Staff member updated!' : 'Staff member added!');
      onClose();
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to save'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    mutation.mutate({
      name,
      title,
      email,
      phone,
      bio,
      color,
      locationId: locationId || null,
      userId: linkedUserId || null,
      status,
      capacity,
      serviceIds: selectedServiceIds,
      weeklySchedule: schedule,
      skills: skills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });
  };

  const toggleService = (serviceId: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId],
    );
  };

  const updateDay = (dayIndex: number, field: string, value: AnyFixMe) => {
    setSchedule((prev) =>
      prev.map((slot, i) => (i === dayIndex ? { ...slot, [field]: value } : slot)),
    );
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="lg"
      flush
    >
      <DialogHeader onClose={onClose}>
        <div className="flex items-center gap-3">
          <div
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold text-white"
            style={{ backgroundColor: color }}
          >
            {name ? name.charAt(0).toUpperCase() : <UserIcon className="size-4" />}
          </div>
          <div>
            <DialogTitle>{isEditing ? 'Edit On-Ground Staff' : 'Add On-Ground Staff'}</DialogTitle>
            <DialogDescription>
              Configure profile, linked services, skills routing, and weekly hours.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form
        id="provider-form"
        onSubmit={handleSubmit}
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <DialogBody className="space-y-6">
          <section className="space-y-4">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant">
              <UserIcon className="size-3.5" /> Profile
            </h4>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Field label="Name" required className="sm:col-span-2">
                <Input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Dr. Sarah Johnson"
                />
              </Field>

              <Field label="Job Title">
                <Input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Senior Barber"
                />
              </Field>

              <Field label="Status">
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className={cn(fieldBase, 'h-9 cursor-pointer')}
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="ON_LEAVE">On Leave</option>
                </select>
              </Field>

              <Field label="Contact Email">
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="sarah@clinic.com"
                />
              </Field>

              <Field label="Phone">
                <div className="flex h-9 items-center overflow-hidden rounded-lg border border-input bg-surface-container-lowest px-3 transition-colors focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/25">
                  <PhoneInput
                    value={phone}
                    onChange={setPhone}
                    placeholder="+27 82 000 0000"
                    className="w-full text-sm text-on-surface"
                  />
                </div>
              </Field>

              <Field label="Short Bio" hint="Shown to customers" className="sm:col-span-2">
                <Textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="10+ years experience specialising in..."
                  rows={2}
                />
              </Field>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-on-surface">Calendar Color</label>
                <div className="flex flex-wrap gap-2">
                  {COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Select color ${c}`}
                      onClick={() => setColor(c)}
                      className="size-6 cursor-pointer rounded-full border-2 transition-transform hover:scale-110"
                      style={{
                        backgroundColor: c,
                        borderColor: color === c ? '#fff' : 'transparent',
                        boxShadow: color === c ? `0 0 0 2px ${c}` : 'none',
                      }}
                    />
                  ))}
                </div>
              </div>

              <Field label="Max Simultaneous Clients">
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                  className="w-24 tabular-nums"
                />
              </Field>
            </div>
          </section>

          <section className="space-y-3 border-t border-border pt-5">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant">
              <MapPin className="size-3.5" /> Location &amp; Account
            </h4>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Field label="Location">
                <select
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className={cn(fieldBase, 'h-9 cursor-pointer')}
                >
                  <option value="">All / Floating</option>
                  {(locations as AnyFixMe[]).map((loc: AnyFixMe) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                label={
                  <span className="inline-flex items-center gap-1">
                    <Link2 className="size-3" /> Link to Member Account
                  </span>
                }
              >
                <select
                  value={linkedUserId}
                  onChange={(e) => setLinkedUserId(e.target.value)}
                  className={cn(fieldBase, 'h-9 cursor-pointer')}
                >
                  <option value="">None (external provider)</option>
                  {(members as AnyFixMe[])
                    .filter((m: AnyFixMe) => !m.isInvite)
                    .map((m: AnyFixMe) => (
                      <option key={m.id} value={m.id}>
                        {m.email}
                      </option>
                    ))}
                </select>
              </Field>
            </div>
          </section>

          {(services as AnyFixMe[]).length > 0 && (
            <section className="space-y-3 border-t border-border pt-5">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant">
                <Briefcase className="size-3.5" /> Services They Provide
              </h4>
              <div className="flex flex-wrap gap-2">
                {(services as AnyFixMe[]).map((svc: AnyFixMe) => {
                  const selected = selectedServiceIds.includes(svc.id);
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => toggleService(svc.id)}
                      className={cn(
                        'flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                        selected
                          ? 'border-primary bg-primary text-white'
                          : 'border-border bg-surface-container-low text-on-surface-variant hover:border-primary/40 hover:text-on-surface',
                      )}
                    >
                      {selected && <Check className="size-3" />}
                      {svc.name}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <section className="space-y-3 border-t border-border pt-5">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant">
              <Briefcase className="size-3.5" /> Skills &amp; Intelligent Routing
            </h4>
            <Field
              label="Provider Skills"
              hint="Providers with matching skills can be auto-assigned to services requiring them."
            >
              <Input
                type="text"
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                placeholder="e.g. Spanish, Pediatric, Advanced Certification (comma separated)"
              />
            </Field>
          </section>

          <section className="space-y-3 border-t border-border pt-5">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant">
              <Clock className="size-3.5" /> Weekly Availability
            </h4>
            <div className="space-y-2">
              {schedule.map((slot, i) => (
                <div
                  key={slot.day}
                  className={cn(
                    'flex items-center gap-3 rounded-xl border p-2.5 transition-colors',
                    slot.enabled
                      ? 'border-border bg-surface-container-lowest'
                      : 'border-transparent bg-surface-container-low opacity-60',
                  )}
                >
                  <button
                    type="button"
                    aria-label={`Toggle ${slot.day}`}
                    onClick={() => updateDay(i, 'enabled', !slot.enabled)}
                    className={cn(
                      'flex size-5 shrink-0 cursor-pointer items-center justify-center rounded border transition-colors',
                      slot.enabled
                        ? 'border-primary bg-primary text-white'
                        : 'border-outline-variant bg-transparent',
                    )}
                  >
                    {slot.enabled && <Check className="size-3" />}
                  </button>
                  <span className="w-8 text-xs font-semibold text-on-surface">
                    {DAY_LABELS[slot.day]}
                  </span>
                  {slot.enabled ? (
                    <>
                      <Input
                        type="time"
                        value={slot.startTime}
                        onChange={(e) => updateDay(i, 'startTime', e.target.value)}
                        className="h-8 w-auto px-2.5 text-xs tabular-nums"
                      />
                      <span className="text-xs text-on-surface-variant">to</span>
                      <Input
                        type="time"
                        value={slot.endTime}
                        onChange={(e) => updateDay(i, 'endTime', e.target.value)}
                        className="h-8 w-auto px-2.5 text-xs tabular-nums"
                      />
                    </>
                  ) : (
                    <span className="text-xs text-on-surface-variant">Unavailable</span>
                  )}
                </div>
              ))}
            </div>
          </section>

          {isEditing && (
            <section className="space-y-3 border-t border-border pt-5">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant">
                <Zap className="size-3.5" /> Desk Access Link
              </h4>
              <div className="space-y-3 rounded-xl border border-primary/20 bg-info-soft/40 p-4">
                <p className="text-xs text-on-surface-variant">
                  Generate a unique link for this staff member to open their{' '}
                  <strong className="text-on-surface">My Desk</strong> on any workstation without a
                  full login.
                </p>
                {deskToken ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-2.5">
                      <ExternalLink className="size-4 shrink-0 text-primary" />
                      <code className="flex-1 truncate text-xs text-on-surface">
                        {typeof window !== 'undefined'
                          ? `${window.location.origin}/staff-desk/${deskToken}`
                          : `/staff-desk/${deskToken}`}
                      </code>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => {
                          const url = `${window.location.origin}/staff-desk/${deskToken}`;
                          navigator.clipboard.writeText(url);
                          toast.success('Desk link copied!');
                        }}
                        title="Copy link"
                      >
                        <Copy className="size-3.5" />
                      </Button>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      disabled={revokingToken}
                      onClick={async () => {
                        if (
                          !confirm(
                            'Revoke this desk link? The staff member will lose access until a new link is generated.',
                          )
                        ) {
                          return;
                        }
                        setRevokingToken(true);
                        try {
                          await fetchApi(`/staff/${provider.id}/desk-token`, { method: 'DELETE' });
                          setDeskToken(null);
                          queryClient.invalidateQueries({ queryKey: ['staffList'] });
                          toast.success('Desk link revoked.');
                        } catch {
                          toast.error('Failed to revoke link.');
                        } finally {
                          setRevokingToken(false);
                        }
                      }}
                      className="text-danger hover:text-danger"
                    >
                      <Trash2 className="size-3" />
                      {revokingToken ? 'Revoking…' : 'Revoke & regenerate'}
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    disabled={generatingToken}
                    loading={generatingToken}
                    onClick={async () => {
                      setGeneratingToken(true);
                      try {
                        const res = await fetchApi(`/staff/${provider.id}/desk-token`, {
                          method: 'POST',
                        });
                        setDeskToken(res.deskToken);
                        queryClient.invalidateQueries({ queryKey: ['staffList'] });
                        toast.success('Desk link generated!');
                      } catch {
                        toast.error('Failed to generate desk link.');
                      } finally {
                        setGeneratingToken(false);
                      }
                    }}
                  >
                    {generatingToken ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Zap className="size-3.5" />
                    )}
                    {generatingToken ? 'Generating…' : 'Generate Desk Link'}
                  </Button>
                )}
              </div>
            </section>
          )}
        </DialogBody>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending || !name} loading={mutation.isPending}>
            {mutation.isPending && <Loader2 className="size-4 animate-spin" />}
            {isEditing ? 'Save Changes' : 'Add Staff Member'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
