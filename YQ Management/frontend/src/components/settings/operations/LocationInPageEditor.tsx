import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Bell,
  Download,
  ExternalLink,
  Layers,
  Loader2,
  MapPin,
  QrCode,
  Save,
  Tv,
} from 'lucide-react';
import { fetchApi } from '../../../lib/api';
import { cn } from '@/lib/utils';
import { ScheduleEditor, WeeklySchedule } from '../../common/ScheduleEditor';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Switch,
  Tabs,
  fieldBase,
} from '../../ui';

interface LocationInPageEditorProps {
  locationId?: string;
  activeSection?: string;
  onBack: () => void;
  copilotOpen: boolean;
  onToggleCopilot: () => void;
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

const PRESETS: Record<string, { label: string; schedule: WeeklySchedule }> = {
  office: {
    label: 'Office (Mon–Fri 9am–5pm)',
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
    label: 'Clinic (Mon–Sat with Lunch)',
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
      saturday: [{ start: '09:00', end: '13:00' }],
      sunday: [],
    },
  },
  retail: {
    label: 'Retail (Mon–Sun 8am–8pm)',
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

export function LocationInPageEditor({
  locationId,
  activeSection = 'profile',
  onBack,
}: LocationInPageEditorProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<'profile' | 'lobby' | 'directory' | 'comms'>(
    'profile',
  );
  const [isDirty, setIsDirty] = useState(false);

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [totalFloors, setTotalFloors] = useState<number | ''>('');
  const [timezone, setTimezone] = useState('Africa/Johannesburg');
  const [phone, setPhone] = useState('');
  const [businessHours, setBusinessHours] = useState<WeeklySchedule>(DEFAULT_HOURS);
  const [exceptionDates, setExceptionDates] = useState<string[]>([]);

  const [walkinCutoffTime, setWalkinCutoffTime] = useState('16:30');
  const [maxWaitingCapacity, setMaxWaitingCapacity] = useState('50');
  const [tvPairingCode] = useState('QM-7821');
  const [tvVoiceLang, setTvVoiceLang] = useState('en-ZA');
  const [tvChimeEnabled, setTvChimeEnabled] = useState(true);
  const [lobbyBanner, setLobbyBanner] = useState('');

  const [inheritComms, setInheritComms] = useState(true);
  const [hasLobbyTv, setHasLobbyTv] = useState(true);
  const [locChannels, setLocChannels] = useState({
    liveSocket: true,
    webPush: true,
    email: true,
    whatsapp: true,
  });

  const { data: location, isLoading: locationLoading } = useQuery({
    queryKey: ['location', locationId],
    queryFn: () => fetchApi(`/location/${locationId}`),
    enabled: Boolean(locationId && locationId !== 'new'),
  });

  const { data: allServices = [] } = useQuery({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service'),
  });

  const { data: tenant } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me').catch(() => null),
  });

  useEffect(() => {
    if (location) {
      setName(location.name || '');
      setAddress(location.address || '');
      setCity(location.city || '');
      setTotalFloors(location.totalFloors || '');
      setTimezone(location.timezone || 'Africa/Johannesburg');

      if (location.businessHours) {
        const newHours: AnyFixMe = { ...DEFAULT_HOURS };
        Object.keys(location.businessHours).forEach((day) => {
          const lower = day.toLowerCase();
          const val = location.businessHours[day];
          if (Array.isArray(val)) {
            newHours[lower] = val;
          } else if (val) {
            newHours[lower] = val.closed ? [] : [{ start: val.start, end: val.end }];
          }
        });
        setBusinessHours(newHours);
      }
      setExceptionDates(location.exceptionDates || []);

      if (location.communicationConfig) {
        setInheritComms(location.communicationConfig.inheritFromParent ?? true);
        if (location.communicationConfig.channelsEnabled) {
          setLocChannels(location.communicationConfig.channelsEnabled);
        }
        if (location.communicationConfig.hasLobbyTv !== undefined) {
          setHasLobbyTv(location.communicationConfig.hasLobbyTv);
        }
      }

      setIsDirty(false);
    } else if (locationId === 'new') {
      setIsDirty(false);
    }
  }, [location, locationId]);

  useEffect(() => {
    if (activeSection && ['profile', 'lobby', 'directory', 'comms'].includes(activeSection)) {
      setActiveTab(activeSection as 'profile' | 'lobby' | 'directory' | 'comms');
    }
  }, [activeSection]);

  const handleSafeBack = () => {
    if (isDirty) {
      if (confirm('You have unsaved changes. Discard and return to Locations list?')) {
        onBack();
      }
    } else {
      onBack();
    }
  };

  const saveMutation = useMutation({
    mutationFn: async (payload: AnyFixMe) => {
      if (locationId && locationId !== 'new') {
        return fetchApi(`/location/${locationId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return fetchApi('/location', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['locations'] });
      queryClient.invalidateQueries({ queryKey: ['location', locationId] });
      toast.success(
        `Location ${locationId && locationId !== 'new' ? 'updated' : 'created'} successfully!`,
      );
      setIsDirty(false);
      onBack();
    },
    onError: (err: AnyFixMe) => {
      toast.error(err.message || 'Failed to save location');
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Location Name is required.');
      setActiveTab('profile');
      return;
    }

    saveMutation.mutate({
      name,
      address,
      city,
      totalFloors: totalFloors !== '' ? Number(totalFloors) : null,
      timezone: timezone || 'Africa/Johannesburg',
      businessHours,
      exceptionDates,
      communicationConfig: {
        inheritFromParent: inheritComms,
        hasLobbyTv,
        channelsEnabled: locChannels,
      },
    });
  };

  const linkedServices = allServices.filter((s: AnyFixMe) => s.locationId === locationId);
  const qrDownloadUrl = tenant?.subdomain
    ? `https://${tenant.subdomain}.qmova.com/kiosk?location=${locationId || 'default'}`
    : `/kiosk?location=${locationId || 'default'}`;

  const commonTimezones = [
    'Africa/Johannesburg',
    'UTC',
    'Asia/Kolkata',
    'Europe/London',
    'Europe/Paris',
    'America/New_York',
    'America/Chicago',
    'America/Los_Angeles',
    'Asia/Dubai',
    'Asia/Singapore',
    'Australia/Sydney',
  ];

  if (locationLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-24">
        <Loader2 className="mb-3 size-6 animate-spin text-primary" />
        <p className="text-xs font-medium text-on-surface-variant">Loading branch settings...</p>
      </div>
    );
  }

  return (
    <div className="w-full pb-16">
      {/* Sticky Editor Header */}
      <div className="sticky top-14 z-20 mb-6 w-full border-b border-border bg-card/95 px-6 pt-3.5 backdrop-blur-md sm:px-8 lg:px-10">
        <div className="mx-auto max-w-7xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSafeBack}
                title="Return to Locations list"
              >
                <ArrowLeft className="size-3.5" />
                <span>Back to Locations</span>
              </Button>
              <div className="hidden h-5 w-px bg-border sm:block" />
              <div className="flex min-w-0 items-center gap-2.5">
                <h1 className="truncate text-lg font-semibold tracking-tight text-on-surface sm:text-xl">
                  {name || (locationId === 'new' ? 'Create New Location' : 'Edit Location')}
                </h1>
                {isDirty && (
                  <Badge dot tone="warning" size="sm">
                    Unsaved changes
                  </Badge>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={handleSafeBack}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSave}
                disabled={saveMutation.isPending}
                loading={saveMutation.isPending}
              >
                {saveMutation.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Save className="size-3.5" />
                )}
                {saveMutation.isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </div>

          <Tabs
            variant="underline"
            aria-label="Location editor sections"
            value={activeTab}
            onChange={setActiveTab}
            items={[
              {
                id: 'profile',
                label: 'Profile & Operating Hours',
                icon: <MapPin className="size-3.5" />,
              },
              {
                id: 'lobby',
                label: 'Lobby, Kiosk & Smart TV',
                icon: <Tv className="size-3.5" />,
              },
              {
                id: 'directory',
                label: `Linked Services (${linkedServices.length})`,
                icon: <Layers className="size-3.5" />,
              },
              {
                id: 'comms',
                label: 'Alerts & Communications',
                icon: <Bell className="size-3.5" />,
              },
            ]}
          />
        </div>
      </div>

      {/* Editor Content */}
      <div className="mx-auto max-w-7xl px-6 sm:px-8 lg:px-10">
        {activeTab === 'profile' && (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <SectionCard>
                <SectionCardHeader
                  title="Branch Identity"
                  description="Physical street address, geographical timezone, and contact details."
                />
                <SectionCardBody className="space-y-4">
                  <Field label="Location Name" required>
                    <Input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setIsDirty(true);
                      }}
                      placeholder="e.g. Uniworld 1 / Downtown Branch"
                    />
                  </Field>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="Street Address">
                      <Input
                        type="text"
                        value={address}
                        onChange={(e) => {
                          setAddress(e.target.value);
                          setIsDirty(true);
                        }}
                        placeholder="e.g. 100 Main Street"
                      />
                    </Field>
                    <Field label="City">
                      <Input
                        type="text"
                        value={city}
                        onChange={(e) => {
                          setCity(e.target.value);
                          setIsDirty(true);
                        }}
                        placeholder="e.g. Cape Town"
                      />
                    </Field>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="Timezone">
                      <select
                        value={timezone}
                        onChange={(e) => {
                          setTimezone(e.target.value);
                          setIsDirty(true);
                        }}
                        className={cn(fieldBase, 'h-9 cursor-pointer')}
                      >
                        {commonTimezones.map((tz) => (
                          <option key={tz} value={tz}>
                            {tz}
                          </option>
                        ))}
                      </select>
                    </Field>

                    <Field label="Total Floors">
                      <Input
                        type="number"
                        min={1}
                        value={totalFloors}
                        onChange={(e) => {
                          setTotalFloors(e.target.value ? Number(e.target.value) : '');
                          setIsDirty(true);
                        }}
                        placeholder="e.g. 2"
                      />
                    </Field>
                  </div>

                  <Field label="Branch WhatsApp / Phone Contact">
                    <Input
                      type="text"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        setIsDirty(true);
                      }}
                      placeholder="e.g. +27 82 123 4567"
                    />
                  </Field>
                </SectionCardBody>
              </SectionCard>
            </div>

            <div className="lg:col-span-6">
              <SectionCard>
                <SectionCardHeader
                  title="Master Operating Hours"
                  description="Services inheriting branch hours operate strictly within these intervals."
                  actions={
                    <div className="flex flex-wrap items-center gap-1.5">
                      {Object.entries(PRESETS).map(([key, p]) => (
                        <Button
                          key={key}
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => {
                            setBusinessHours(p.schedule);
                            setIsDirty(true);
                            toast.success(`Applied ${p.label}`);
                          }}
                        >
                          {key.toUpperCase()}
                        </Button>
                      ))}
                    </div>
                  }
                />
                <SectionCardBody>
                  <ScheduleEditor
                    schedule={businessHours}
                    onChange={(sch) => {
                      setBusinessHours(sch);
                      setIsDirty(true);
                    }}
                    exceptionDates={exceptionDates}
                    onChangeExceptions={(dates: string[]) => {
                      setExceptionDates(dates);
                      setIsDirty(true);
                    }}
                  />
                </SectionCardBody>
              </SectionCard>
            </div>
          </div>
        )}

        {activeTab === 'lobby' && (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <SectionCard>
                <SectionCardHeader
                  title="Walk-In & Front-Door QR"
                  description="Generate print posters for customers scanning to join from the entrance."
                />
                <SectionCardBody className="space-y-4">
                  <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-surface-container-low p-4">
                    <div className="flex items-center gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-info-soft text-primary">
                        <QrCode className="size-5" />
                      </div>
                      <div>
                        <h4 className="text-xs font-semibold text-on-surface">
                          Entrance Check-In QR Poster
                        </h4>
                        <p className="mt-0.5 text-xs text-on-surface-variant">
                          High-resolution printable poster for your reception desk.
                        </p>
                      </div>
                    </div>
                    <a
                      href={qrDownloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-white shadow-xs transition-colors hover:bg-sky-600"
                    >
                      <Download className="size-3.5" />
                      Download
                    </a>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <Field
                      label="Daily Walk-In Cutoff Time"
                      hint="Registration closes automatically after this hour."
                    >
                      <Input
                        type="time"
                        value={walkinCutoffTime}
                        onChange={(e) => {
                          setWalkinCutoffTime(e.target.value);
                          setIsDirty(true);
                        }}
                      />
                    </Field>

                    <Field
                      label="Max Waiting Capacity"
                      hint="Caps simultaneous active waiting room tickets."
                    >
                      <Input
                        type="number"
                        min={5}
                        value={maxWaitingCapacity}
                        onChange={(e) => {
                          setMaxWaitingCapacity(e.target.value);
                          setIsDirty(true);
                        }}
                      />
                    </Field>
                  </div>
                </SectionCardBody>
              </SectionCard>
            </div>

            <div className="lg:col-span-6">
              <SectionCard>
                <SectionCardHeader
                  title="Smart TV & Digital Signage"
                  description="Configure waiting room screen pairing, audio chime, and voice announcements."
                />
                <SectionCardBody className="space-y-4">
                  <div className="space-y-1.5 rounded-xl border border-border bg-surface-container-low p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-on-surface">TV Pairing Code</span>
                      <Badge tone="info" size="sm" className="font-mono">
                        {tvPairingCode}
                      </Badge>
                    </div>
                    <p className="text-xs text-on-surface-variant">
                      Open <strong className="text-on-surface">qmova.com/tv</strong> on any Smart TV
                      browser and enter this code.
                    </p>
                  </div>

                  <Field label="AI Voice Announcement Accent">
                    <select
                      value={tvVoiceLang}
                      onChange={(e) => {
                        setTvVoiceLang(e.target.value);
                        setIsDirty(true);
                      }}
                      className={cn(fieldBase, 'h-9 cursor-pointer')}
                    >
                      <option value="en-ZA">English (South Africa) - Natural Warmth</option>
                      <option value="en-GB">English (United Kingdom) - Formal RP</option>
                      <option value="en-US">English (United States) - Clear Neutral</option>
                      <option value="af-ZA">Afrikaans</option>
                      <option value="zu-ZA">isiZulu</option>
                    </select>
                  </Field>

                  <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-container-low px-3.5 py-3">
                    <span className="text-xs font-medium text-on-surface">
                      Play airport-style chime before calling ticket number
                    </span>
                    <Switch
                      checked={tvChimeEnabled}
                      onCheckedChange={(checked) => {
                        setTvChimeEnabled(checked);
                        setIsDirty(true);
                      }}
                      aria-label="Play airport-style chime before calling ticket number"
                    />
                  </div>

                  <Field label="Lobby Announcement Banner">
                    <Input
                      type="text"
                      value={lobbyBanner}
                      onChange={(e) => {
                        setLobbyBanner(e.target.value);
                        setIsDirty(true);
                      }}
                      placeholder="e.g. Free Wi-Fi: GuestWiFi | Password: welcome2026"
                    />
                  </Field>
                </SectionCardBody>
              </SectionCard>
            </div>
          </div>
        )}

        {activeTab === 'directory' && (
          <SectionCard>
            <SectionCardHeader
              title={`Linked Services at this Branch (${linkedServices.length})`}
              description="Every service operating at this location. Jump straight into its service editor."
            />
            <SectionCardBody>
              {linkedServices.length === 0 ? (
                <EmptyState
                  icon={<Layers className="size-5" />}
                  title="No services assigned"
                  description="No services are currently assigned to this location."
                />
              ) : (
                <div className="divide-y divide-border">
                  {linkedServices.map((svc: AnyFixMe) => (
                    <div key={svc.id} className="flex items-center justify-between gap-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex size-8 items-center justify-center rounded-lg bg-info-soft text-primary">
                          <Layers className="size-4" />
                        </div>
                        <div>
                          <h4 className="text-xs font-semibold text-on-surface">{svc.name}</h4>
                          <p className="text-xs text-on-surface-variant">
                            {svc.expectedDuration} mins •{' '}
                            {svc.basePrice ? `R${svc.basePrice / 100}` : 'Free'}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="link"
                        size="xs"
                        onClick={() => {
                          router.push(
                            `/dashboard/settings/operations?tab=services&edit=${svc.id}&section=overview`,
                          );
                        }}
                      >
                        Edit Service <ExternalLink className="size-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </SectionCardBody>
          </SectionCard>
        )}

        {activeTab === 'comms' && (
          <SectionCard>
            <SectionCardHeader
              title="Branch Alerts & Communication Override"
              description="Customize notification channels and waterfall rules specifically for this location."
            />
            <SectionCardBody className="space-y-4">
              <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-surface-container-low p-4">
                <div>
                  <div className="text-xs font-semibold text-on-surface">
                    Inherit from Global Communication Matrix
                  </div>
                  <div className="mt-0.5 text-xs text-on-surface-variant">
                    Automatically inherits tenant-wide notification rules and waterfall policies.
                  </div>
                </div>
                <Switch
                  checked={inheritComms}
                  onCheckedChange={setInheritComms}
                  aria-label="Inherit from Global Communication Matrix"
                />
              </div>

              {!inheritComms && (
                <div className="space-y-4 pt-1">
                  <div className="flex items-center justify-between gap-4 rounded-xl border border-success/25 bg-success-soft p-4">
                    <div>
                      <div className="text-xs font-semibold text-on-surface">
                        Branch Has Physical Lobby TV Screen &amp; Voice Chime
                      </div>
                      <div className="mt-0.5 text-xs text-on-surface-variant">
                        Suppresses paid WhatsApp messages for in-lobby queue calls when Smart TV
                        signage is active.
                      </div>
                    </div>
                    <Switch
                      checked={hasLobbyTv}
                      onCheckedChange={setHasLobbyTv}
                      aria-label="Branch Has Physical Lobby TV Screen and Voice Chime"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-on-surface">
                      Enabled Channels for this Location
                    </div>
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                      {[
                        { key: 'liveSocket' as const, label: 'Live PWA ($0)' },
                        { key: 'webPush' as const, label: 'Web Push ($0)' },
                        { key: 'email' as const, label: 'Email SES ($0.0001)' },
                        { key: 'whatsapp' as const, label: 'WhatsApp ($0.0095)' },
                      ].map((ch) => (
                        <label
                          key={ch.key}
                          className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-surface-container-low p-3 text-xs font-medium text-on-surface"
                        >
                          <input
                            type="checkbox"
                            checked={locChannels[ch.key]}
                            onChange={(e) =>
                              setLocChannels({ ...locChannels, [ch.key]: e.target.checked })
                            }
                            className="size-4 rounded border-input accent-primary"
                          />
                          <span>{ch.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </SectionCardBody>
          </SectionCard>
        )}
      </div>
    </div>
  );
}
