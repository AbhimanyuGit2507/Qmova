import React, { useEffect, useState } from 'react';
import { Bell, ChevronDown, ChevronUp, Clock, Globe, Loader2, Moon, Sparkles } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { cn } from '@/lib/utils';
import { ScheduleEditor, WeeklySchedule } from '../common/ScheduleEditor';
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
  Switch,
  fieldBase,
} from '../ui';

interface LocationModalProps {
  isOpen: boolean;
  onClose: () => void;
  location?: AnyFixMe;
}

const DEFAULT_HOURS: WeeklySchedule = {
  monday: [{ start: '09:00', end: '17:00' }],
  tuesday: [{ start: '09:00', end: '17:00' }],
  wednesday: [{ start: '09:00', end: '17:00' }],
  thursday: [{ start: '09:00', end: '17:00' }],
  friday: [{ start: '09:00', end: '17:00' }],
  saturday: [],
  sunday: [],
};

const PRESET_HOURS: Record<string, { label: string; schedule: WeeklySchedule }> = {
  office: {
    label: 'Standard Office (Mon-Fri 9AM-5PM)',
    schedule: {
      monday: [{ start: '09:00', end: '17:00' }],
      tuesday: [{ start: '09:00', end: '17:00' }],
      wednesday: [{ start: '09:00', end: '17:00' }],
      thursday: [{ start: '09:00', end: '17:00' }],
      friday: [{ start: '09:00', end: '17:00' }],
      saturday: [],
      sunday: [],
    },
  },
  clinic: {
    label: 'Hospital / Clinic (Mon-Sat 9AM-5PM with Lunch Break)',
    schedule: {
      monday: [
        { start: '09:00', end: '12:00' },
        { start: '13:00', end: '17:00' },
      ],
      tuesday: [
        { start: '09:00', end: '12:00' },
        { start: '13:00', end: '17:00' },
      ],
      wednesday: [
        { start: '09:00', end: '12:00' },
        { start: '13:00', end: '17:00' },
      ],
      thursday: [
        { start: '09:00', end: '12:00' },
        { start: '13:00', end: '17:00' },
      ],
      friday: [
        { start: '09:00', end: '12:00' },
        { start: '13:00', end: '17:00' },
      ],
      saturday: [
        { start: '09:00', end: '12:00' },
        { start: '13:00', end: '17:00' },
      ],
      sunday: [],
    },
  },
  retail: {
    label: 'Extended Retail (Mon-Sun 8AM-8PM)',
    schedule: {
      monday: [{ start: '08:00', end: '20:00' }],
      tuesday: [{ start: '08:00', end: '20:00' }],
      wednesday: [{ start: '08:00', end: '20:00' }],
      thursday: [{ start: '08:00', end: '20:00' }],
      friday: [{ start: '08:00', end: '20:00' }],
      saturday: [{ start: '08:00', end: '20:00' }],
      sunday: [{ start: '08:00', end: '20:00' }],
    },
  },
};

export function LocationModal({ isOpen, onClose, location }: LocationModalProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [latitude, setLatitude] = useState<string>('');
  const [longitude, setLongitude] = useState<string>('');
  const [checkinRadiusMeters, setCheckinRadiusMeters] = useState<string>('');
  const [totalFloors, setTotalFloors] = useState<number | ''>('');
  const [timezone, setTimezone] = useState(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Johannesburg';
    } catch {
      return 'Africa/Johannesburg';
    }
  });

  const [businessHours, setBusinessHours] = useState<WeeklySchedule>(DEFAULT_HOURS);
  const [exceptionDates, setExceptionDates] = useState<string[]>([]);

  const [commWebPush, setCommWebPush] = useState(true);
  const [commEmail, setCommEmail] = useState(true);
  const [commWhatsApp, setCommWhatsApp] = useState(true);
  const [quietHoursEnabled, setQuietHoursEnabled] = useState(false);
  const [quietHoursStart, setQuietHoursStart] = useState('20:00');
  const [quietHoursEnd, setQuietHoursEnd] = useState('07:30');
  const [allowUrgentDuringQuiet, setAllowUrgentDuringQuiet] = useState(true);
  const [branchSenderName, setBranchSenderName] = useState('');
  const [showCommSettings, setShowCommSettings] = useState(false);

  useEffect(() => {
    if (isOpen) {
      if (location) {
        setName(location.name || '');
        setSlug(location.slug || '');
        setAddress(location.address || '');
        setCity(location.city || '');
        setLatitude(location.latitude != null ? String(location.latitude) : '');
        setLongitude(location.longitude != null ? String(location.longitude) : '');
        setCheckinRadiusMeters(
          location.checkinRadiusMeters != null ? String(location.checkinRadiusMeters) : '',
        );
        setTotalFloors(location.totalFloors || '');
        setTimezone(
          location.timezone ||
            Intl.DateTimeFormat().resolvedOptions().timeZone ||
            'Africa/Johannesburg',
        );

        if (location.businessHours) {
          const newHours: AnyFixMe = { ...DEFAULT_HOURS };
          Object.keys(location.businessHours).forEach((day) => {
            const lowerDay = day.toLowerCase();
            const val = location.businessHours[day];
            if (Array.isArray(val)) {
              newHours[lowerDay] = val;
            } else if (val) {
              newHours[lowerDay] = val.closed ? [] : [{ start: val.start, end: val.end }];
            }
          });
          setBusinessHours(newHours);
        } else {
          setBusinessHours(DEFAULT_HOURS);
        }
        setExceptionDates(location.exceptionDates || []);

        const comm = location.communicationConfig || {};
        setCommWebPush(comm.channelsEnabled?.webPush !== false);
        setCommEmail(comm.channelsEnabled?.email !== false);
        setCommWhatsApp(comm.channelsEnabled?.whatsapp !== false);
        setQuietHoursEnabled(comm.quietHours?.enabled === true);
        setQuietHoursStart(comm.quietHours?.startLocalTime || '20:00');
        setQuietHoursEnd(comm.quietHours?.endLocalTime || '07:30');
        setAllowUrgentDuringQuiet(comm.quietHours?.allowUrgentTurnCallsDuringQuietHours !== false);
        setBranchSenderName(comm.customSender?.emailFromName || '');
      } else {
        setName('');
        setSlug('');
        setAddress('');
        setCity('');
        setLatitude('');
        setLongitude('');
        setCheckinRadiusMeters('');
        setTotalFloors('');
        setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
        setBusinessHours(DEFAULT_HOURS);
        setExceptionDates([]);
        setCommWebPush(true);
        setCommEmail(true);
        setCommWhatsApp(true);
        setQuietHoursEnabled(false);
        setQuietHoursStart('20:00');
        setQuietHoursEnd('07:30');
        setAllowUrgentDuringQuiet(true);
        setBranchSenderName('');
        setShowCommSettings(false);
      }
    }
  }, [location, isOpen]);

  const saveMutation = useMutation({
    mutationFn: (data: AnyFixMe) => {
      if (location) {
        return fetchApi(`/location/${location.id}`, {
          method: 'PATCH',
          body: JSON.stringify(data),
        });
      }
      return fetchApi('/location', { method: 'POST', body: JSON.stringify(data) });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['locations'] });
      queryClient.invalidateQueries({ queryKey: ['location'] });
      toast.success(`Location ${location ? 'updated' : 'created'} successfully`);
      onClose();
    },
    onError: (err: AnyFixMe) => toast.error(err.message || 'Failed to save location'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    saveMutation.mutate({
      name,
      slug:
        slug.trim() ||
        name
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)+/g, '') ||
        undefined,
      address,
      city,
      latitude: latitude.trim() !== '' ? Number(latitude) : null,
      longitude: longitude.trim() !== '' ? Number(longitude) : null,
      checkinRadiusMeters:
        checkinRadiusMeters.trim() !== '' ? Number(checkinRadiusMeters) : null,
      totalFloors: totalFloors !== '' ? Number(totalFloors) : null,
      timezone: timezone || 'UTC',
      businessHours,
      exceptionDates,
      communicationConfig: {
        channelsEnabled: {
          liveSocket: true,
          webPush: commWebPush,
          email: commEmail,
          whatsapp: commWhatsApp,
          sms: false,
        },
        quietHours: {
          enabled: quietHoursEnabled,
          startLocalTime: quietHoursStart,
          endLocalTime: quietHoursEnd,
          allowUrgentTurnCallsDuringQuietHours: allowUrgentDuringQuiet,
        },
        customSender: {
          emailFromName: branchSenderName.trim() || undefined,
        },
      },
    });
  };

  const applyPreset = (presetKey: string) => {
    const preset = PRESET_HOURS[presetKey];
    if (preset) {
      setBusinessHours(preset.schedule);
      toast.success(`Applied "${preset.label}" preset`);
    }
  };

  const commonTimezones = [
    'Asia/Kolkata',
    'UTC',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'Europe/London',
    'Europe/Paris',
    'Europe/Berlin',
    'Asia/Dubai',
    'Asia/Singapore',
    'Asia/Tokyo',
    'Australia/Sydney',
    'Africa/Johannesburg',
  ];

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="xl"
      flush
    >
      <DialogHeader onClose={onClose}>
        <DialogTitle>{location ? 'Edit Location' : 'Create Location'}</DialogTitle>
        <DialogDescription>Configure details, timezone, and operating hours.</DialogDescription>
      </DialogHeader>

      <form
        id="location-form"
        onSubmit={handleSubmit}
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <DialogBody className="space-y-6">
          <section className="space-y-4">
            <h4 className="border-b border-border pb-2 text-xs font-semibold text-on-surface-variant">
              General Info
            </h4>

            <Field label="Location Name" required>
              <Input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Downtown Office"
              />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Address">
                <Input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. 123 Main St"
                />
              </Field>
              <Field label="City">
                <Input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. New York"
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 rounded-xl border border-border bg-surface-container-low/50 p-3.5">
              <Field label="Booking URL Slug" hint="Used in /booking/[slug]">
                <Input
                  type="text"
                  value={slug}
                  onChange={(e) =>
                    setSlug(
                      e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9-]+/g, '-'),
                    )
                  }
                  placeholder="main-branch"
                  className="font-mono text-xs"
                />
              </Field>
              <Field label="Latitude" hint="For distance sorting">
                <Input
                  type="number"
                  step="any"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  placeholder="-26.2041"
                  className="font-mono text-xs"
                />
              </Field>
              <Field
                label={
                  <span className="flex items-center justify-between gap-2">
                    <span>Longitude</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!navigator.geolocation) {
                          toast.error('Geolocation is not supported in this browser');
                          return;
                        }
                        navigator.geolocation.getCurrentPosition(
                          (pos) => {
                            setLatitude(pos.coords.latitude.toFixed(6));
                            setLongitude(pos.coords.longitude.toFixed(6));
                            toast.success('GPS coordinates filled from your current position');
                          },
                          () => toast.error('Unable to read current GPS location'),
                        );
                      }}
                      className="text-[10px] font-semibold text-primary hover:underline cursor-pointer"
                    >
                      Use current GPS
                    </button>
                  </span>
                }
                hint="For nearest branch finder"
              >
                <Input
                  type="number"
                  step="any"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  placeholder="28.0473"
                  className="font-mono text-xs"
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                label={
                  <span className="inline-flex items-center gap-1.5">
                    <Globe className="size-3.5 text-primary" /> Timezone
                  </span>
                }
                required
                hint="Ensures appointments align accurately with local opening hours."
              >
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  required
                  className={cn(fieldBase, 'h-9 cursor-pointer')}
                >
                  {!commonTimezones.includes(timezone) && (
                    <option value={timezone}>{timezone} (Current)</option>
                  )}
                  {commonTimezones.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Total Floors" hint="For ticket wayfinding instructions.">
                <Input
                  type="number"
                  min={1}
                  max={200}
                  value={totalFloors}
                  onChange={(e) =>
                    setTotalFloors(e.target.value === '' ? '' : Number(e.target.value))
                  }
                  placeholder="e.g. 3"
                />
              </Field>
            </div>

            <Field
              label="GPS Check-in Radius (meters)"
              hint="Distance limit around this branch when geofence check-in is enabled in Experience settings. Leave empty or 0 for default (250m)."
            >
              <Input
                type="number"
                min={0}
                max={50000}
                step={10}
                value={checkinRadiusMeters}
                onChange={(e) => setCheckinRadiusMeters(e.target.value)}
                placeholder="e.g. 250"
                className="font-mono text-xs sm:max-w-xs"
              />
            </Field>
          </section>

          <section className="space-y-4">
            <div className="border-b border-border pb-2">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                <Clock className="size-3.5 text-primary" /> Operating Hours &amp; Schedule
              </h4>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                Services can inherit this schedule or define custom hours.
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-border bg-surface-container-low p-3">
              <span className="flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
                <Sparkles className="size-3.5 text-warning" />
                Quick Presets
              </span>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="xs" onClick={() => applyPreset('office')}>
                  Office (Mon-Fri 9-5)
                </Button>
                <Button type="button" variant="outline" size="xs" onClick={() => applyPreset('clinic')}>
                  Hospital / Clinic (Mon-Sat 9-5 with Lunch Break)
                </Button>
                <Button type="button" variant="outline" size="xs" onClick={() => applyPreset('retail')}>
                  7 Days (8AM - 8PM)
                </Button>
              </div>
            </div>

            <ScheduleEditor
              schedule={businessHours}
              onChange={setBusinessHours}
              exceptionDates={exceptionDates}
              onChangeExceptions={setExceptionDates}
            />
          </section>

          <section className="space-y-4 rounded-xl border border-border bg-surface-container-low p-4">
            <button
              type="button"
              onClick={() => setShowCommSettings(!showCommSettings)}
              className="flex w-full cursor-pointer items-center justify-between text-left"
            >
              <div className="flex items-center gap-2.5">
                <Bell className="size-4 text-primary" />
                <div>
                  <h4 className="text-sm font-semibold text-on-surface">
                    Branch Communications &amp; Quiet Hours
                  </h4>
                  <p className="text-xs text-on-surface-variant">
                    Configure delivery channels, quiet hours, and branch sender overrides
                  </p>
                </div>
              </div>
              {showCommSettings ? (
                <ChevronUp className="size-4 text-on-surface-variant" />
              ) : (
                <ChevronDown className="size-4 text-on-surface-variant" />
              )}
            </button>

            {showCommSettings && (
              <div className="space-y-4 border-t border-border pt-3">
                <div className="space-y-2">
                  <label className="text-xs font-medium text-on-surface">
                    Branch Delivery Channels
                  </label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {[
                      { label: 'Web Push', checked: commWebPush, onChange: setCommWebPush },
                      { label: 'Email (SES)', checked: commEmail, onChange: setCommEmail },
                      { label: 'WhatsApp', checked: commWhatsApp, onChange: setCommWhatsApp },
                    ].map((ch) => (
                      <label
                        key={ch.label}
                        className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-card p-2.5 text-xs font-medium text-on-surface"
                      >
                        <input
                          type="checkbox"
                          checked={ch.checked}
                          onChange={(e) => ch.onChange(e.target.checked)}
                          className="size-4 rounded border-input accent-primary"
                        />
                        <span>{ch.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 rounded-xl border border-border bg-card p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Moon className="size-4 text-primary" />
                      <div>
                        <span className="text-xs font-semibold text-on-surface">
                          Enforce Quiet Hours
                        </span>
                        <p className="text-xs text-on-surface-variant">
                          Hold automated marketing &amp; reminders overnight
                        </p>
                      </div>
                    </div>
                    <Switch
                      checked={quietHoursEnabled}
                      onCheckedChange={setQuietHoursEnabled}
                      aria-label="Enforce Quiet Hours"
                    />
                  </div>

                  {quietHoursEnabled && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <Field label="Quiet Period Start">
                        <Input
                          type="time"
                          value={quietHoursStart}
                          onChange={(e) => setQuietHoursStart(e.target.value)}
                          className="h-8 text-xs"
                        />
                      </Field>
                      <Field label="Quiet Period End">
                        <Input
                          type="time"
                          value={quietHoursEnd}
                          onChange={(e) => setQuietHoursEnd(e.target.value)}
                          className="h-8 text-xs"
                        />
                      </Field>
                      <label className="col-span-2 flex cursor-pointer items-center gap-2 text-xs text-on-surface-variant">
                        <input
                          type="checkbox"
                          checked={allowUrgentDuringQuiet}
                          onChange={(e) => setAllowUrgentDuringQuiet(e.target.checked)}
                          className="size-3.5 rounded border-input accent-primary"
                        />
                        <span>
                          Always permit urgent &ldquo;Your Turn / Ticket Called&rdquo; announcements
                        </span>
                      </label>
                    </div>
                  )}
                </div>

                <Field
                  label="Branch Sender Display Name (Optional)"
                  hint="Overrides your organization name in email headers and notifications for this location."
                >
                  <Input
                    type="text"
                    value={branchSenderName}
                    onChange={(e) => setBranchSenderName(e.target.value)}
                    placeholder="e.g. Macheni Health Centre - Sandton"
                  />
                </Field>
              </div>
            )}
          </section>
        </DialogBody>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={saveMutation.isPending || !name.trim()}
            loading={saveMutation.isPending}
          >
            {saveMutation.isPending && <Loader2 className="size-4 animate-spin" />}
            {saveMutation.isPending
              ? 'Saving...'
              : location
                ? 'Save Location'
                : 'Create Location'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
