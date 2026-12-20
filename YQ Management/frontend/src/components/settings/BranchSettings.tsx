import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, Clock, Globe, MapPin, Moon, Sparkles, Zap } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { draftFromLocation, draftToPayload, type LocationDraft, type WeeklyHours } from '@/lib/location-draft';
import { ScheduleEditor, type WeeklySchedule } from '../common/ScheduleEditor';
import { SmartRulesFields } from './SmartRules';
import { Badge, Button, Field, Input, Notice, SectionCard, Switch, fieldBase } from '../ui';

export type SetDraft = (patch: Partial<LocationDraft>) => void;
export interface SectionProps {
  draft: LocationDraft;
  set: SetDraft;
}

const FALLBACK_TIMEZONES = [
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

const TIMEZONES: string[] = (() => {
  try {
    const supported = (Intl as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone');
    return supported && supported.length > 0 ? supported : FALLBACK_TIMEZONES;
  } catch {
    return FALLBACK_TIMEZONES;
  }
})();

const weekdays = (slots: { start: string; end: string }[], days: string[]): WeeklyHours =>
  Object.fromEntries(
    ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((d) => [
      d,
      days.includes(d) ? slots : [],
    ]),
  );
const MON_FRI = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
const PRESETS: { label: string; hours: WeeklyHours }[] = [
  { label: 'Office (Mon-Fri 9-5)', hours: weekdays([{ start: '09:00', end: '17:00' }], MON_FRI) },
  {
    label: 'Clinic (Mon-Sat 9-5, lunch break)',
    hours: weekdays(
      [
        { start: '09:00', end: '12:00' },
        { start: '13:00', end: '17:00' },
      ],
      [...MON_FRI, 'saturday'],
    ),
  },
  {
    label: '7 days (8AM-8PM)',
    hours: weekdays([{ start: '08:00', end: '20:00' }], [...MON_FRI, 'saturday', 'sunday']),
  },
];

export function BranchDetailsFields({ draft, set }: SectionProps) {
  const useGps = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported in this browser');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        set({ latitude: pos.coords.latitude.toFixed(6), longitude: pos.coords.longitude.toFixed(6) });
        toast.success('Map pin set from your current position');
      },
      () => toast.error('Unable to read current GPS location'),
    );
  };

  return (
    <div className="space-y-4">
      <Field label="Branch name" required>
        <Input
          required
          value={draft.name}
          onChange={(e) => set({ name: e.target.value })}
          placeholder="e.g. Downtown Office"
        />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Address">
          <Input value={draft.address} onChange={(e) => set({ address: e.target.value })} placeholder="e.g. 123 Main St" />
        </Field>
        <Field label="City">
          <Input value={draft.city} onChange={(e) => set({ city: e.target.value })} placeholder="e.g. New York" />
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
          hint="Booking times follow this clock."
        >
          <select
            value={draft.timezone}
            onChange={(e) => set({ timezone: e.target.value })}
            required
            className={cn(fieldBase, 'h-9 cursor-pointer')}
          >
            {!TIMEZONES.includes(draft.timezone) && <option value={draft.timezone}>{draft.timezone} (Current)</option>}
            {TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Booking link name" hint="Used in /booking/[name]">
          <Input
            value={draft.slug}
            onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-') })}
            placeholder="main-branch"
            className="font-mono text-xs"
          />
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-surface-container-low/50 p-3.5 sm:grid-cols-3">
        <Field label="Latitude" hint="Finds the nearest branch">
          <Input
            type="number"
            step="any"
            value={draft.latitude}
            onChange={(e) => set({ latitude: e.target.value })}
            placeholder="-26.2041"
            className="font-mono text-xs"
          />
        </Field>
        <Field label="Longitude">
          <Input
            type="number"
            step="any"
            value={draft.longitude}
            onChange={(e) => set({ longitude: e.target.value })}
            placeholder="28.0473"
            className="font-mono text-xs"
          />
        </Field>
        <div className="flex items-end">
          <Button type="button" variant="outline" size="sm" onClick={useGps}>
            <MapPin className="size-3.5" /> Use my location
          </Button>
        </div>
      </div>
      <Field label="Floors" hint="For directions on tickets.">
        <Input
          type="number"
          min={1}
          max={200}
          value={draft.totalFloors}
          onChange={(e) => set({ totalFloors: e.target.value })}
          placeholder="e.g. 3"
          className="sm:max-w-xs"
        />
      </Field>
    </div>
  );
}

export function BranchHoursFields({ draft, set }: SectionProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-xl border border-border bg-surface-container-low p-3">
        <span className="flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
          <Sparkles className="size-3.5 text-warning" /> Quick presets
        </span>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <Button key={p.label} type="button" variant="outline" size="xs" onClick={() => set({ businessHours: p.hours })}>
              {p.label}
            </Button>
          ))}
        </div>
      </div>
      <ScheduleEditor
        schedule={draft.businessHours as WeeklySchedule}
        onChange={(businessHours) => set({ businessHours: businessHours as WeeklyHours })}
        exceptionDates={draft.exceptionDates}
        onChangeExceptions={(exceptionDates) => set({ exceptionDates })}
      />
    </div>
  );
}

export function BranchCheckinFields({ draft, set }: SectionProps) {
  return (
    <Field
      label="Check-in distance (meters)"
      hint={
        <>
          How close customers must be to check in from their phone, when distance check-in is enabled in{' '}
          <Link href="/dashboard/settings/workspace?tab=customer" className="font-medium text-primary underline">
            Customer Experience
          </Link>
          . Empty means 250 m.
        </>
      }
    >
      <Input
        type="number"
        min={0}
        max={50000}
        step={10}
        value={draft.checkinRadiusMeters}
        onChange={(e) => set({ checkinRadiusMeters: e.target.value })}
        placeholder="250"
        className="font-mono text-xs sm:max-w-xs"
      />
    </Field>
  );
}

export function BranchMessagesFields({ draft, set }: SectionProps) {
  const { data: matrix } = useQuery<AnyFixMe>({
    queryKey: ['communication', 'matrix'],
    queryFn: () => fetchApi('/communication/matrix'),
    staleTime: 60_000,
  });
  const { data: tenant } = useQuery<AnyFixMe>({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
    staleTime: 60_000,
  });

  const wsChannels = matrix?.channelsEnabled ?? {};
  const waConnected = tenant ? Boolean(tenant.whatsappConnected) : true;

  const channels = [
    {
      label: 'Browser alerts',
      key: 'commWebPush' as const,
      status: wsChannels.webPush === false ? 'Blocked by workspace' : null,
    },
    {
      label: 'Email',
      key: 'commEmail' as const,
      status: wsChannels.email === false ? 'Blocked by workspace' : null,
    },
    {
      label: 'WhatsApp',
      key: 'commWhatsApp' as const,
      status:
        wsChannels.whatsapp === false
          ? 'Blocked by workspace'
          : !waConnected
            ? 'Not connected'
            : null,
    },
  ];
  const blockedChannels = [
    wsChannels.webPush === false ? 'Browser alerts' : null,
    wsChannels.email === false ? 'Email' : null,
    wsChannels.whatsapp === false ? 'WhatsApp' : null,
  ].filter(Boolean);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <span className="text-xs font-medium text-on-surface">Channels this branch may use</span>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {channels.map((ch) => {
            const wsBlocked =
              (ch.key === 'commWebPush' && wsChannels.webPush === false) ||
              (ch.key === 'commEmail' && wsChannels.email === false) ||
              (ch.key === 'commWhatsApp' && wsChannels.whatsapp === false);
            return (
              <label
                key={ch.key}
                className={`flex flex-col gap-1 rounded-lg border border-border bg-card p-2.5 text-xs font-medium text-on-surface ${
                  wsBlocked ? 'cursor-not-allowed opacity-65' : 'cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={draft[ch.key]}
                    disabled={wsBlocked}
                    onChange={(e) => set({ [ch.key]: e.target.checked })}
                    className="size-4 rounded border-input accent-primary"
                  />
                  <span>{ch.label}</span>
                </div>
                {ch.status && (
                  <Badge tone="warning" size="sm" className="self-start text-[10px]">
                    {ch.status}
                  </Badge>
                )}
              </label>
            );
          })}
        </div>
        {blockedChannels.length > 0 && (
          <Notice tone="warning">
            {blockedChannels.join(', ')} {blockedChannels.length === 1 ? 'is' : 'are'} disabled at the workspace level — this branch setting acts as a ceiling and cannot re-enable {blockedChannels.length === 1 ? 'it' : 'them'}. Manage defaults in{' '}
            <Link href="/dashboard/settings/integrations?tab=matrix" className="font-semibold underline">
              Messages &amp; Templates
            </Link>
            .
          </Notice>
        )}
      </div>

      <div className="space-y-3 rounded-xl border border-border bg-card p-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Moon className="size-4 text-primary" />
            <div>
              <span className="text-xs font-semibold text-on-surface">Quiet hours</span>
              <p className="text-xs text-on-surface-variant">
                Hold reminders overnight for this branch. Overrides workspace quiet hours in{' '}
                <Link href="/dashboard/settings/integrations?tab=matrix" className="font-medium text-primary underline">
                  Messages &amp; Templates
                </Link>
                .
              </p>
            </div>
          </div>
          <Switch
            checked={draft.quietHoursEnabled}
            onCheckedChange={(quietHoursEnabled) => set({ quietHoursEnabled })}
            aria-label="Quiet hours"
          />
        </div>
        {draft.quietHoursEnabled && (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <Field label="From">
              <Input type="time" value={draft.quietHoursStart} onChange={(e) => set({ quietHoursStart: e.target.value })} />
            </Field>
            <Field label="Until">
              <Input type="time" value={draft.quietHoursEnd} onChange={(e) => set({ quietHoursEnd: e.target.value })} />
            </Field>
            <label className="col-span-2 flex cursor-pointer items-center gap-2 text-xs text-on-surface-variant">
              <input
                type="checkbox"
                checked={draft.allowUrgentDuringQuiet}
                onChange={(e) => set({ allowUrgentDuringQuiet: e.target.checked })}
                className="size-3.5 rounded border-input accent-primary"
              />
              <span>Still send &ldquo;It&rsquo;s your turn&rdquo; alerts</span>
            </label>
          </div>
        )}
      </div>

      <Field label="Sender name (optional)" hint="Shown instead of your business name on this branch's emails.">
        <Input
          value={draft.branchSenderName}
          onChange={(e) => set({ branchSenderName: e.target.value })}
          placeholder="e.g. Macheni Health Centre - Sandton"
        />
      </Field>
    </div>
  );
}

export const BRANCH_SECTIONS = [
  { id: 'details', title: 'Branch details', icon: MapPin, Fields: BranchDetailsFields },
  { id: 'hours', title: 'Opening hours', icon: Clock, Fields: BranchHoursFields },
  { id: 'checkin', title: 'Check-in distance', icon: MapPin, Fields: BranchCheckinFields },
  { id: 'messages', title: 'Message channels & quiet hours', icon: Bell, Fields: BranchMessagesFields },
  { id: 'rules', title: 'Smart rules', icon: Zap, Fields: SmartRulesFields },
] as const;

interface BranchSettingsProps {
  location: AnyFixMe;
  /** Section to scroll to (`?tab=`). */
  section?: string | null;
}

/** Full-page editor for one branch, with a single Save bar. */
export function BranchSettings({ location, section }: BranchSettingsProps) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<LocationDraft>(() => draftFromLocation(location));
  const [baseline, setBaseline] = useState(location);
  if (baseline !== location && baseline?.id !== location?.id) {
    // another branch picked: start from its saved values
    setBaseline(location);
    setDraft(draftFromLocation(location));
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftFromLocation(baseline));
  const set: SetDraft = (patch) => setDraft((d) => ({ ...d, ...patch }));

  useEffect(() => {
    if (!section) return;
    document.getElementById(`branch-${section}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [section, location?.id]);

  const save = useMutation({
    mutationFn: () =>
      fetchApi(`/location/${location.id}`, {
        method: 'PATCH',
        body: JSON.stringify(draftToPayload(draft, baseline)),
      }),
    onSuccess: (saved: AnyFixMe) => {
      const next = saved && saved.id ? saved : { ...baseline, ...draftToPayload(draft, baseline) };
      setBaseline(next);
      setDraft(draftFromLocation(next));
      queryClient.invalidateQueries({ queryKey: ['locations'] });
      queryClient.invalidateQueries({ queryKey: ['location'] });
      toast.success('Branch saved');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Failed to save branch'),
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (draft.name.trim()) save.mutate();
      }}
      className="space-y-5 pb-20"
    >
      {BRANCH_SECTIONS.map(({ id, title, icon: Icon, Fields }) => (
        <SectionCard key={id} id={`branch-${id}`} className="scroll-mt-4">
          <div className="space-y-4 p-4 sm:p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-on-surface">
              <Icon className="size-4 text-primary" /> {title}
            </h2>
            <Fields draft={draft} set={set} />
          </div>
        </SectionCard>
      ))}

      {dirty && (
        <div className="sticky bottom-0 z-10 -mx-1 flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 shadow-lg">
          <span className="text-xs text-on-surface-variant">Unsaved changes</span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setDraft(draftFromLocation(baseline))}>
              Discard
            </Button>
            <Button type="submit" size="sm" loading={save.isPending} disabled={!draft.name.trim()}>
              Save branch
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
