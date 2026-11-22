import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Save,
  MapPin,
  Clock,
  Tv,
  Users,
  QrCode,
  Download,
  Volume2,
  ExternalLink,
  Loader2,
  Check,
  Building,
  Layers,
  Sparkles,
  Phone,
  Bell,
} from 'lucide-react';
import { fetchApi } from '../../../lib/api';
import { toast } from 'sonner';
import { ScheduleEditor, WeeklySchedule } from '../../common/ScheduleEditor';

interface LocationInPageEditorProps {
  locationId?: string; // If undefined, "Create Location" mode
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
      monday: [{ start: '09:00', end: '12:00' }, { start: '13:00', end: '17:00' }],
      tuesday: [{ start: '09:00', end: '12:00' }, { start: '13:00', end: '17:00' }],
      wednesday: [{ start: '09:00', end: '12:00' }, { start: '13:00', end: '17:00' }],
      thursday: [{ start: '09:00', end: '12:00' }, { start: '13:00', end: '17:00' }],
      friday: [{ start: '09:00', end: '12:00' }, { start: '13:00', end: '17:00' }],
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
  copilotOpen,
  onToggleCopilot,
}: LocationInPageEditorProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<'profile' | 'lobby' | 'directory' | 'comms'>('profile');
  const [isDirty, setIsDirty] = useState(false);

  // ── Tab 1: Profile & Operating Hours ──
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [totalFloors, setTotalFloors] = useState<number | ''>('');
  const [timezone, setTimezone] = useState('Africa/Johannesburg');
  const [phone, setPhone] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [businessHours, setBusinessHours] = useState<WeeklySchedule>(DEFAULT_HOURS);
  const [exceptionDates, setExceptionDates] = useState<string[]>([]);

  // ── Tab 2: Lobby, Kiosk & TV ──
  const [walkinCutoffTime, setWalkinCutoffTime] = useState('16:30');
  const [maxWaitingCapacity, setMaxWaitingCapacity] = useState('50');
  const [tvPairingCode, setTvPairingCode] = useState('QM-7821');
  const [tvVoiceLang, setTvVoiceLang] = useState('en-ZA');
  const [tvChimeEnabled, setTvChimeEnabled] = useState(true);
  const [lobbyBanner, setLobbyBanner] = useState('');

  // ── Tab 4: Local Communication Policy Override ──
  const [inheritComms, setInheritComms] = useState(true);
  const [hasLobbyTv, setHasLobbyTv] = useState(true);
  const [locChannels, setLocChannels] = useState({
    liveSocket: true,
    webPush: true,
    email: true,
    whatsapp: true,
  });

  // Fetch Location
  const { data: location, isLoading: locationLoading } = useQuery({
    queryKey: ['location', locationId],
    queryFn: () => fetchApi(`/location/${locationId}`),
    enabled: Boolean(locationId && locationId !== 'new'),
  });

  // Fetch Linked Services
  const { data: allServices = [] } = useQuery({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service'),
  });

  // Fetch Linked Staff
  const { data: allStaff = [] } = useQuery({
    queryKey: ['staff'],
    queryFn: () => fetchApi('/staff').catch(() => []),
  });

  // Fetch Tenant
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
      setActiveTab(activeSection as any);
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
    mutationFn: async (payload: any) => {
      if (locationId && locationId !== 'new') {
        return fetchApi(`/location/${locationId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        return fetchApi('/location', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['locations'] });
      queryClient.invalidateQueries({ queryKey: ['location', locationId] });
      toast.success(`Location ${locationId && locationId !== 'new' ? 'updated' : 'created'} successfully!`);
      setIsDirty(false);
      onBack();
    },
    onError: (err: any) => {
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

  const linkedServices = allServices.filter((s: any) => s.locationId === locationId);
  const linkedStaff = allStaff.filter((st: any) => st.locationId === locationId);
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
        <Loader2 className="w-8 h-8 animate-spin text-primary mb-3" />
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading branch settings...</p>
      </div>
    );
  }

  return (
    <div className="w-full pb-20">
      {/* ── STICKY EDITOR HEADER (FLUSH EDGE-TO-EDGE WITH ZERO GAPS) ── */}
      <div className="sticky top-14 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 px-6 sm:px-8 lg:px-10 py-3.5 mb-8 shadow-xs w-full">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={handleSafeBack}
                className="group inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-800/90 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 hover:text-zinc-900 dark:hover:text-white text-xs font-semibold shadow-2xs transition-all"
                title="Return to Locations list"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 group-hover:-translate-x-0.5 transition-transform" />
                <span>Back to Locations</span>
              </button>
              <div className="h-5 w-px bg-zinc-200 dark:bg-zinc-800 hidden sm:block" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="font-bold text-lg sm:text-xl text-zinc-900 dark:text-white tracking-tight truncate">
                    {name || (locationId === 'new' ? 'Create New Location' : 'Edit Location')}
                  </h1>
                  {isDirty && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[11px] font-bold animate-pulse">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      Unsaved changes
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleSafeBack}
                className="px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saveMutation.isPending}
                className="px-5 py-2 rounded-xl bg-primary hover:bg-primary/90 active:scale-[0.98] text-white text-xs font-bold shadow-md shadow-primary/20 flex items-center gap-2 transition-all disabled:opacity-50"
              >
                {saveMutation.isPending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Changes</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* ── 3 HORIZONTAL EDITOR TABS ── */}
          <div className="flex items-center gap-2 border-t border-zinc-200/80 dark:border-zinc-800/80 mt-3 pt-2.5 overflow-x-auto scrollbar-none">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 ${
                activeTab === 'profile'
                  ? 'bg-primary text-white shadow-sm ring-1 ring-primary/40 font-bold'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white bg-zinc-100/70 dark:bg-zinc-800/50 hover:bg-zinc-200/80 dark:hover:bg-zinc-800 border border-zinc-200/60 dark:border-zinc-700/60'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Profile & Operating Hours</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('lobby')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 ${
                activeTab === 'lobby'
                  ? 'bg-primary text-white shadow-sm ring-1 ring-primary/40 font-bold'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white bg-zinc-100/70 dark:bg-zinc-800/50 hover:bg-zinc-200/80 dark:hover:bg-zinc-800 border border-zinc-200/60 dark:border-zinc-700/60'
              }`}
            >
              <Tv className="w-3.5 h-3.5" />
              <span>Lobby, Kiosk & Smart TV</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('directory')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 ${
                activeTab === 'directory'
                  ? 'bg-primary text-white shadow-sm ring-1 ring-primary/40 font-bold'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white bg-zinc-100/70 dark:bg-zinc-800/50 hover:bg-zinc-200/80 dark:hover:bg-zinc-800 border border-zinc-200/60 dark:border-zinc-700/60'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Linked Services & Staff ({linkedServices.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('comms')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 ${
                activeTab === 'comms'
                  ? 'bg-primary text-white shadow-sm ring-1 ring-primary/40 font-bold'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white bg-zinc-100/70 dark:bg-zinc-800/50 hover:bg-zinc-200/80 dark:hover:bg-zinc-800 border border-zinc-200/60 dark:border-zinc-700/60'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Alerts & Communications</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── EDITOR CANVAS CONTAINER (ALIGNED WITH HEADER CONTENT) ── */}
      <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10">

      {/* ── TAB 1: PROFILE & OPERATING HOURS (2-COLUMN GRID 50% / 50%) ── */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-in fade-in duration-200">
          {/* Left Column: Branch Identity */}
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-card dark:bg-dark-card border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="border-b border-zinc-200 dark:border-zinc-800/80 pb-3">
                <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-100">Branch Identity</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Physical street address, geographical timezone, and contact details.
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
                  Location Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="e.g. Uniworld 1 / Downtown Branch"
                  className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-xl px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white outline-none focus:border-primary font-bold transition-colors"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
                    Street Address
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => {
                      setAddress(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="e.g. 100 Main Street"
                    className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-xl px-3.5 py-2 text-xs text-zinc-900 dark:text-white outline-none focus:border-primary transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
                    City
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => {
                      setCity(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="e.g. Cape Town"
                    className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-xl px-3.5 py-2 text-xs text-zinc-900 dark:text-white outline-none focus:border-primary transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
                    Timezone
                  </label>
                  <select
                    value={timezone}
                    onChange={(e) => {
                      setTimezone(e.target.value);
                      setIsDirty(true);
                    }}
                    className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white outline-none font-medium transition-colors"
                  >
                    {commonTimezones.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
                    Total Floors
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={totalFloors}
                    onChange={(e) => {
                      setTotalFloors(e.target.value ? Number(e.target.value) : '');
                      setIsDirty(true);
                    }}
                    placeholder="e.g. 2"
                    className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-xl px-3.5 py-2 text-xs text-zinc-900 dark:text-white outline-none transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
                  Branch WhatsApp / Phone Contact
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="e.g. +27 82 123 4567"
                  className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-xl px-3.5 py-2 text-xs text-zinc-900 dark:text-white outline-none transition-colors"
                />
              </div>
            </div>
          </div>

          {/* Right Column: Master Schedule */}
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-card dark:bg-dark-card border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800/80">
                <div>
                  <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-100">Master Operating Hours</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Services inheriting hours will operate strictly within these intervals.
                  </p>
                </div>

                {/* Preset Chips */}
                <div className="flex items-center gap-1.5">
                  {Object.entries(PRESETS).map(([key, p]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setBusinessHours(p.schedule);
                        setIsDirty(true);
                        toast.success(`Applied ${p.label}`);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-primary/10 hover:text-primary text-[10px] font-bold text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 transition-colors"
                    >
                      {key.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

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
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: LOBBY, KIOSK & SMART TV (2-COLUMN GRID 50% / 50%) ── */}
      {activeTab === 'lobby' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-in fade-in duration-200">
          {/* Left Column: Walk-In & QR Check-In */}
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-card dark:bg-dark-card border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="border-b border-zinc-200 dark:border-zinc-800/80 pb-3">
                <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-100">Walk-In & Front-Door QR</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Generate print posters for customers scanning to join from the pavement.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                    <QrCode className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-zinc-900 dark:text-white">Entrance Check-In QR Poster</h4>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      High-resolution vector printable for your reception desk.
                    </p>
                  </div>
                </div>
                <a
                  href={qrDownloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-2 rounded-xl bg-primary text-white text-xs font-bold flex items-center gap-1.5 shadow-sm hover:bg-primary/90 transition-all shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </a>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1">
                    Daily Walk-In Cutoff Time
                  </label>
                  <input
                    type="time"
                    value={walkinCutoffTime}
                    onChange={(e) => {
                      setWalkinCutoffTime(e.target.value);
                      setIsDirty(true);
                    }}
                    className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-3 py-2 text-xs text-zinc-900 dark:text-white font-bold"
                  />
                  <p className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-1">
                    Registration automatically closes after this hour.
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1">
                    Max Waiting Capacity
                  </label>
                  <input
                    type="number"
                    min="5"
                    value={maxWaitingCapacity}
                    onChange={(e) => {
                      setMaxWaitingCapacity(e.target.value);
                      setIsDirty(true);
                    }}
                    className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-3 py-2 text-xs text-zinc-900 dark:text-white font-bold"
                  />
                  <p className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-1">
                    Caps maximum tickets in waiting room simultaneously.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Smart TV Display */}
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-card dark:bg-dark-card border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="border-b border-zinc-200 dark:border-zinc-800/80 pb-3">
                <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-100">Smart TV & Digital Signage</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Configure waiting room screen pairing, audio chime, and voice announcements.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-zinc-900 dark:text-white">TV Pairing Code</span>
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-primary/10 border border-primary/20 text-primary">
                    {tvPairingCode}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Open <strong className="text-zinc-700 dark:text-zinc-200">qmova.com/tv</strong> on any Smart TV browser and enter this 6-character code.
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
                  AI Voice Announcement Accent
                </label>
                <select
                  value={tvVoiceLang}
                  onChange={(e) => {
                    setTvVoiceLang(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-3 py-2 text-xs text-zinc-900 dark:text-white font-medium"
                >
                  <option value="en-ZA">English (South Africa) - Natural Warmth</option>
                  <option value="en-GB">English (United Kingdom) - Formal RP</option>
                  <option value="en-US">English (United States) - Clear Neutral</option>
                  <option value="af-ZA">Afrikaans</option>
                  <option value="zu-ZA">isiZulu</option>
                </select>
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2.5 p-2 rounded-xl border border-zinc-200/60 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 text-xs text-zinc-800 dark:text-zinc-200 cursor-pointer hover:bg-zinc-100/60 dark:hover:bg-zinc-800/40 transition-colors">
                  <input
                    type="checkbox"
                    checked={tvChimeEnabled}
                    onChange={(e) => {
                      setTvChimeEnabled(e.target.checked);
                      setIsDirty(true);
                    }}
                    className="rounded text-primary focus:ring-primary w-4 h-4"
                  />
                  <span className="font-medium">Play airport-style chime before calling ticket number</span>
                </label>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1.5">
                  Lobby Announcement Banner
                </label>
                <input
                  type="text"
                  value={lobbyBanner}
                  onChange={(e) => {
                    setLobbyBanner(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="e.g. Free Wi-Fi: GuestWiFi | Password: welcome2026"
                  className="w-full bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-3 py-2 text-xs text-zinc-900 dark:text-white"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 3: LINKED SERVICES & STAFF (DIRECTORY) ── */}
      {activeTab === 'directory' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="bg-card dark:bg-dark-card border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="border-b border-zinc-200 dark:border-zinc-800/80 pb-3">
              <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-100">
                Linked Services at this Branch ({linkedServices.length})
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Every service operating at this location. Click any row to jump directly into its full-canvas editor.
              </p>
            </div>

            {linkedServices.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 py-6 text-center border border-dashed border-zinc-300 dark:border-zinc-700 rounded-xl bg-zinc-50/50 dark:bg-zinc-900/30">
                No services currently assigned to this location.
              </p>
            ) : (
              <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
                {linkedServices.map((svc: any) => (
                  <div key={svc.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                        <Layers className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-zinc-900 dark:text-white">{svc.name}</h4>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {svc.expectedDuration} mins • {svc.basePrice ? `R${svc.basePrice / 100}` : 'Free'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        router.push(`/dashboard/settings/operations?tab=services&edit=${svc.id}&section=overview`);
                      }}
                      className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
                    >
                      <span>Edit Service</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 4: ALERTS & COMMUNICATIONS ── */}
      {activeTab === 'comms' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <div className="bg-surface-bright dark:bg-zinc-900 rounded-2xl p-6 border border-border dark:border-dark-border shadow-sm space-y-6">
            <div>
              <h3 className="text-base font-bold text-on-surface dark:text-white">Branch Alerts & Communication Override</h3>
              <p className="text-xs text-zinc-500 mt-0.5">Customize notification channels and waterfall rules specifically for this clinic location.</p>
            </div>

            <label className="flex items-center gap-3 p-3.5 rounded-xl border border-border dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/40 cursor-pointer">
              <input
                type="checkbox"
                checked={inheritComms}
                onChange={(e) => setInheritComms(e.target.checked)}
                className="w-4 h-4 rounded text-primary"
              />
              <div>
                <div className="text-xs font-bold text-on-surface dark:text-white">Inherit from Global Communication Matrix</div>
                <div className="text-[11px] text-zinc-500">When enabled, this branch automatically inherits the tenant-wide rules and waterfall policies.</div>
              </div>
            </label>

            {!inheritComms && (
              <div className="space-y-4 pt-2">
                <label className="flex items-center gap-3 p-3.5 rounded-xl border border-border dark:border-zinc-700 bg-emerald-50/50 dark:bg-emerald-950/20 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasLobbyTv}
                    onChange={(e) => setHasLobbyTv(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-600"
                  />
                  <div>
                    <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200">Branch Has Physical Lobby TV Screen & Voice Chime</div>
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400">Automatically suppresses paid WhatsApp messages for in-clinic queue calls, relying on live Smart TV displays.</div>
                  </div>
                </label>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">Enabled Channels for this Location:</div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <label className="flex items-center gap-2 p-3 rounded-xl border border-border dark:border-zinc-700 bg-white dark:bg-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={locChannels.liveSocket}
                        onChange={(e) => setLocChannels({ ...locChannels, liveSocket: e.target.checked })}
                        className="w-4 h-4 rounded text-emerald-600"
                      />
                      <span className="text-xs font-semibold">Live PWA ($0)</span>
                    </label>

                    <label className="flex items-center gap-2 p-3 rounded-xl border border-border dark:border-zinc-700 bg-white dark:bg-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={locChannels.webPush}
                        onChange={(e) => setLocChannels({ ...locChannels, webPush: e.target.checked })}
                        className="w-4 h-4 rounded text-purple-600"
                      />
                      <span className="text-xs font-semibold">Web Push ($0)</span>
                    </label>

                    <label className="flex items-center gap-2 p-3 rounded-xl border border-border dark:border-zinc-700 bg-white dark:bg-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={locChannels.email}
                        onChange={(e) => setLocChannels({ ...locChannels, email: e.target.checked })}
                        className="w-4 h-4 rounded text-blue-600"
                      />
                      <span className="text-xs font-semibold">Email SES ($0.0001)</span>
                    </label>

                    <label className="flex items-center gap-2 p-3 rounded-xl border border-border dark:border-zinc-700 bg-white dark:bg-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={locChannels.whatsapp}
                        onChange={(e) => setLocChannels({ ...locChannels, whatsapp: e.target.checked })}
                        className="w-4 h-4 rounded text-emerald-600"
                      />
                      <span className="text-xs font-semibold">WhatsApp ($0.0095)</span>
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
