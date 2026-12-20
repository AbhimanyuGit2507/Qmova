import React, { useState, useSyncExternalStore } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertCircle,
  Building2,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react';
import { fetchApi, getBackendUrl } from '../../lib/api';
import { cn, getTenantUrl, slugify } from '../../lib/utils';
import { useAuth } from '../AuthContext';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Switch,
  Tabs,
  fieldBase,
} from '../ui';

interface GoogleIntegration {
  id: string;
  email: string;
  tokenExpiry: string | null;
  hasRefreshToken?: boolean;
  isRevoked?: boolean;
  isExpired?: boolean;
  createdAt: string;
}

interface LocationSetting {
  id: string;
  name: string;
  googleIntegrationId: string | null;
  googlePlaceId: string | null;
  googleCalendarId: string | null;
}

interface GoogleCalendarItem {
  id: string;
  summary: string;
  primary?: boolean;
  isScopeLimited?: boolean;
  isExpired?: boolean;
  notice?: string;
  warning?: string;
}

function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success('Copied to clipboard!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Failed to copy');
    }
  };

  return (
    <Button type="button" variant="outline" size="sm" onClick={handleCopy}>
      {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
      {copied ? 'Copied!' : label}
    </Button>
  );
}

function TokenStatusBadge({
  tokenExpiry,
  hasRefreshToken,
  isRevoked,
  isExpired,
}: {
  tokenExpiry: string | null;
  hasRefreshToken?: boolean;
  isRevoked?: boolean;
  isExpired?: boolean;
}) {
  const [now] = useState(() => Date.now());
  if (isRevoked || (tokenExpiry && new Date(tokenExpiry).getTime() === 0)) {
    return (
      <Badge dot tone="danger" size="sm">
        Token Revoked
      </Badge>
    );
  }
  if (isExpired) {
    return (
      <Badge dot tone="warning" size="sm">
        Session Expired
      </Badge>
    );
  }
  if (hasRefreshToken || !tokenExpiry || new Date(tokenExpiry).getTime() > now) {
    return (
      <Badge dot tone="success" size="sm">
        Connected & Active
      </Badge>
    );
  }
  return (
    <Badge dot tone="warning" size="sm">
      Refresh Needed
    </Badge>
  );
}

function CalendarPicker({
  integrationId,
  value,
  onChange,
  onReauth,
}: {
  integrationId: string;
  value: string;
  onChange: (val: string) => void;
  onReauth: () => void;
}) {
  const { data: calendars = [], isLoading, error } = useQuery<GoogleCalendarItem[]>({
    queryKey: ['google-calendars', integrationId],
    queryFn: async (): Promise<GoogleCalendarItem[]> => {
      const res = await fetchApi(`/integrations/google/calendars/${integrationId}`);
      return Array.isArray(res) ? res : [];
    },
    enabled: !!integrationId,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <div className="flex h-9 items-center gap-2 rounded-lg border border-border bg-surface-container-low px-3.5 text-xs text-on-surface-variant">
        <Loader2 className="size-3.5 animate-spin text-primary" /> Loading Google calendars…
      </div>
    );
  }

  const noticeItem = calendars.find((c) => c.notice || c.isScopeLimited);
  const warningItem = calendars.find((c) => c.warning || c.isExpired);
  const warningMsg = warningItem?.warning || (error as AnyFixMe)?.message;

  return (
    <div className="space-y-2">
      <select
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        className={cn(fieldBase, 'h-9 cursor-pointer')}
      >
        <option value="">Primary Calendar (Default)</option>
        {calendars
          .filter((cal) => cal.id !== 'primary')
          .map((cal) => (
            <option key={cal.id} value={cal.id}>
              {cal.summary}
            </option>
          ))}
      </select>

      {noticeItem?.notice && (
        <Notice
          tone="info"
          icon={<CheckCircle2 />}
          action={
            <Button type="button" variant="link" size="xs" onClick={onReauth}>
              Reconnect
            </Button>
          }
          className="px-3 py-2 text-xs"
        >
          {noticeItem.notice}
        </Notice>
      )}

      {warningMsg && (
        <Notice
          tone="warning"
          icon={<AlertCircle />}
          action={
            <Button type="button" variant="link" size="xs" onClick={onReauth}>
              Re-authorize
            </Button>
          }
          className="px-3 py-2 text-xs"
        >
          {warningMsg}
        </Notice>
      )}
    </div>
  );
}

function GoogleMark({ className = 'size-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M21.35 11.1H12.18v2.73h5.96c-.59 3.4-3.56 5.14-5.96 5.14C8.37 19 5 15.97 5 12S8.2 4.73 12.2 4.73c2.31 0 3.69 1.02 4.59 1.97L18.91 4.6C17.25 2.92 15 2 12.2 2 6.42 2 2 6.8 2 12s4.16 10 10.25 10C17.6 22 22 18.33 22 12.91c0-1.15-.15-1.81-.65-1.81z"
        fill="currentColor"
      />
    </svg>
  );
}

export default function GoogleBusinessSettings() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [enableSmartReviews, setEnableSmartReviews] = useState(false);
  const [reviewWaitThresholdMins, setReviewWaitThresholdMins] = useState(15);
  const [locations, setLocations] = useState<LocationSetting[]>([]);
  const [disconnectConfirm, setDisconnectConfirm] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [selectedLocationSlug, setSelectedLocationSlug] = useState<string>('all');
  // False on the server and first paint, true in the browser.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const { data: settings, isLoading } = useQuery({
    queryKey: ['google-business-settings'],
    queryFn: () => fetchApi('/integrations/google/business-profile'),
  });

  // Load the saved settings into the form whenever they are fetched.
  const [loadedSettings, setLoadedSettings] = useState<unknown>(null);
  if (settings !== loadedSettings) {
    setLoadedSettings(settings);
    if (settings) {
      setEnableSmartReviews(settings.tenant?.enableSmartReviews || false);
      setReviewWaitThresholdMins(settings.tenant?.reviewWaitThresholdMins || 15);
      setLocations(JSON.parse(JSON.stringify(settings.locations || [])));
    }
  }

  const updateSettingsMutation = useMutation({
    mutationFn: (data: AnyFixMe) =>
      fetchApi('/integrations/google/business-profile', {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['google-business-settings'] });
      toast.success('Google Suite settings updated successfully.');
    },
    onError: () => toast.error('Failed to save settings'),
  });

  const disconnectMutation = useMutation({
    mutationFn: (integrationId: string) =>
      fetchApi(`/integrations/google/${integrationId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['google-business-settings'] });
      toast.success('Google account unlinked.');
      setDisconnectConfirm(null);
    },
    onError: () => toast.error('Failed to disconnect account'),
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateSettingsMutation.mutateAsync({
        enableSmartReviews,
        reviewWaitThresholdMins,
        locations: locations.map((l) => ({
          id: l.id,
          googleIntegrationId: l.googleIntegrationId || null,
          googlePlaceId: l.googlePlaceId || null,
          googleCalendarId: l.googleCalendarId || null,
        })),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLocationChange = (index: number, field: keyof LocationSetting, value: string) => {
    const updated = [...locations];
    updated[index] = {
      ...updated[index],
      [field]: value || null,
      ...(field === 'googleIntegrationId' ? { googleCalendarId: null } : {}),
    };
    setLocations(updated);
  };

  const integrations: GoogleIntegration[] = settings?.googleIntegrations || [];
  const tenantSubdomain: string = settings?.tenant?.subdomain || user?.tenant?.subdomain || '';

  const getBookingUrlForSlug = (slug?: string) => {
    if (!mounted || !tenantSubdomain) return '';
    if (!slug || slug === 'all') {
      return getTenantUrl(tenantSubdomain, '/booking');
    }
    return getTenantUrl(tenantSubdomain, `/booking/${slug}`);
  };

  const bookingUrl = getBookingUrlForSlug(selectedLocationSlug);
  const isGoogleConnected = integrations.length > 0;

  const handleConnectGoogle = () => {
    window.location.href = `${getBackendUrl()}/auth/google?intent=link_tenant`;
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-20">
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-xs font-medium text-on-surface-variant">
          Loading Google Suite settings…
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Connected Google Accounts */}
      <SectionCard>
        <SectionCardHeader
          icon={<GoogleMark className="text-primary" />}
          title="Google Workspace & Connected Accounts"
          description="Connect business Google accounts to synchronize appointments with Google Calendar, trigger post-visit reviews, and attach booking links on Google Maps."
          actions={
            <Button type="button" size="sm" onClick={handleConnectGoogle}>
              <Plus className="size-4" />
              {isGoogleConnected ? 'Add Google Account' : 'Connect Google Account'}
            </Button>
          }
        />

        <SectionCardBody className="space-y-3">
          {integrations.length === 0 ? (
            <EmptyState
              icon={<Building2 className="size-5" />}
              title="No Google account connected"
              description="Connect your Google account to automatically mirror Qmova appointments to Google Calendar and enable Smart WhatsApp reviews."
              action={
                <Button type="button" size="sm" onClick={handleConnectGoogle}>
                  <GoogleMark className="size-3.5" />
                  Connect Google Account
                </Button>
              }
            />
          ) : (
            integrations.map((integration) => (
              <div
                key={integration.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-surface-container-low p-4 md:flex-row md:items-center"
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-info-soft text-sm font-semibold text-primary">
                    {integration.email[0].toUpperCase()}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-on-surface">
                        {integration.email}
                      </span>
                      <TokenStatusBadge
                        tokenExpiry={integration.tokenExpiry}
                        hasRefreshToken={integration.hasRefreshToken}
                        isRevoked={integration.isRevoked}
                        isExpired={integration.isExpired}
                      />
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                      <span className="inline-flex items-center gap-1 text-success">
                        <Check className="size-3" /> Calendar Sync Enabled
                      </span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1 text-primary">
                        <Star className="size-3" /> Review Link Ready
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end md:self-auto">
                  {(integration.isRevoked || integration.isExpired) && (
                    <Button type="button" variant="outline" size="sm" onClick={handleConnectGoogle}>
                      <RefreshCw className="size-3.5" /> Re-authorize
                    </Button>
                  )}

                  {disconnectConfirm === integration.id ? (
                    <div className="flex items-center gap-2 rounded-lg border border-danger/20 bg-danger-soft px-2.5 py-1">
                      <span className="text-xs font-medium text-danger">Disconnect?</span>
                      <Button
                        type="button"
                        variant="destructive"
                        size="xs"
                        onClick={() => disconnectMutation.mutate(integration.id)}
                        loading={disconnectMutation.isPending}
                      >
                        Remove
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => setDisconnectConfirm(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setDisconnectConfirm(integration.id)}
                      title="Disconnect Account"
                      className="text-on-surface-variant hover:text-danger"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </SectionCardBody>
      </SectionCard>

      {/* Google Calendar 2-Way Sync */}
      <SectionCard>
        <SectionCardHeader
          icon={<Calendar />}
          title="Google Calendar 2-Way Sync"
          description="Appointments are pushed to the selected calendar, and busy events block overlapping booking slots."
        />

        <SectionCardBody className="space-y-4">
          {locations.length === 0 ? (
            <p className="text-xs text-on-surface-variant">
              No locations configured in your workspace.
            </p>
          ) : (
            locations.map((loc, index) => {
              const hasIntegration = Boolean(loc.googleIntegrationId);
              return (
                <div
                  key={loc.id}
                  className="space-y-4 rounded-xl border border-border bg-surface-container-low p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MapPin className="size-4 text-primary" />
                      <span className="text-sm font-semibold text-on-surface">{loc.name}</span>
                    </div>
                    {hasIntegration ? (
                      <Badge tone="success" size="sm">
                        <CheckCheck className="size-3" /> Sync Active
                      </Badge>
                    ) : (
                      <Badge tone="neutral" size="sm">
                        Sync Paused
                      </Badge>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <Field label="Google Account">
                      <select
                        value={loc.googleIntegrationId || ''}
                        onChange={(e) =>
                          handleLocationChange(index, 'googleIntegrationId', e.target.value)
                        }
                        className={cn(fieldBase, 'h-9 cursor-pointer')}
                      >
                        <option value="">— No calendar sync —</option>
                        {integrations.map((int) => (
                          <option key={int.id} value={int.id}>
                            {int.email}
                          </option>
                        ))}
                      </select>
                    </Field>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-on-surface">
                        Target Google Calendar
                      </label>
                      {hasIntegration ? (
                        <CalendarPicker
                          integrationId={loc.googleIntegrationId!}
                          value={loc.googleCalendarId || ''}
                          onChange={(val) => handleLocationChange(index, 'googleCalendarId', val)}
                          onReauth={handleConnectGoogle}
                        />
                      ) : (
                        <div className="flex h-9 items-center rounded-lg border border-dashed border-border bg-surface-container px-3.5 text-xs text-on-surface-variant">
                          Select a Google account to configure calendar
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </SectionCardBody>
      </SectionCard>

      {/* Post-Visit CSAT & Recovery */}
      <SectionCard>
        <SectionCardHeader
          icon={<Star />}
          title="Post-Visit CSAT & Recovery"
          description="Ask every customer for a rating and a Google review after their visit, and alert a manager privately when a wait ran long or a score came in low."
          actions={
            <div className="flex items-center gap-3">
              <Badge tone="info" size="sm">
                Same ask for everyone
              </Badge>
              <Switch
                id="smartReviewsToggle"
                checked={enableSmartReviews}
                aria-label="Enable Post-Visit CSAT & Recovery"
                onCheckedChange={setEnableSmartReviews}
              />
            </div>
          }
        />

        <SectionCardBody className="space-y-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {[
              {
                step: '01',
                title: 'Service Completed',
                desc: 'When a visit or appointment completes, Qmova sends the customer a thank-you message.',
              },
              {
                step: '02',
                title: 'Same Ask for Everyone',
                desc: 'Every customer is asked to rate the visit from 1 to 5 and gets the same Google review link.',
              },
              {
                step: '03',
                title: 'Private Recovery Alert',
                desc: 'A long wait or a 1–3 star score alerts your manager in the Inbox so they can follow up.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="space-y-1.5 rounded-xl border border-border bg-surface-container-low p-4"
              >
                <span className="font-mono text-[11px] font-semibold text-primary">
                  STEP {item.step}
                </span>
                <h3 className="text-xs font-semibold text-on-surface">{item.title}</h3>
                <p className="text-xs leading-relaxed text-on-surface-variant">{item.desc}</p>
              </div>
            ))}
          </div>

          {enableSmartReviews && (
            <div className="space-y-5 border-t border-border pt-5">
              <div className="space-y-3 rounded-xl border border-border bg-surface-container-low p-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-medium text-on-surface">
                      Long-Wait Alert
                    </h3>
                    <p className="text-xs text-on-surface-variant">
                      Alert a manager when a customer waited longer than this.
                    </p>
                  </div>
                  <Badge tone="info" size="md" className="font-semibold tabular-nums">
                    {reviewWaitThresholdMins} mins
                  </Badge>
                </div>

                <input
                  type="range"
                  min={5}
                  max={60}
                  step={5}
                  value={reviewWaitThresholdMins}
                  onChange={(e) => setReviewWaitThresholdMins(Number(e.target.value))}
                  aria-label="Long-wait alert threshold in minutes"
                  className="h-2 w-full cursor-pointer rounded-lg bg-surface-container-highest accent-primary"
                />

                <p className="text-xs text-on-surface-variant">
                  Waits over {reviewWaitThresholdMins} minutes raise a private alert in your
                  Inbox. The customer still gets the same review request as everyone else.
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-on-surface">
                    Google Place IDs & Review Links
                  </h3>
                  <a
                    href="https://developers.google.com/maps/documentation/javascript/examples/places-placeid-finder"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    Google Place ID Finder <ExternalLink className="size-3" />
                  </a>
                </div>

                {locations.map((loc, index) => {
                  const placeId = loc.googlePlaceId?.trim();
                  const testReviewUrl = placeId
                    ? `https://search.google.com/local/writereview?placeid=${placeId}`
                    : '';

                  return (
                    <div
                      key={loc.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-surface-container-low p-3.5 md:flex-row md:items-center"
                    >
                      <div className="flex min-w-[140px] items-center gap-2">
                        <MapPin className="size-4 shrink-0 text-primary" />
                        <span className="truncate text-sm font-medium text-on-surface">
                          {loc.name}
                        </span>
                      </div>

                      <div className="flex w-full flex-1 flex-col items-stretch gap-2 sm:flex-row sm:items-center">
                        <Input
                          type="text"
                          placeholder="e.g. ChIJN1t_tDeuEmsRUsoyG83frY4"
                          value={loc.googlePlaceId || ''}
                          onChange={(e) =>
                            handleLocationChange(index, 'googlePlaceId', e.target.value)
                          }
                          className="font-mono text-xs"
                        />

                        {testReviewUrl ? (
                          <a
                            href={testReviewUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-success transition-colors hover:bg-surface-container-low whitespace-nowrap"
                          >
                            <ExternalLink className="size-3.5" /> Test Review Link
                          </a>
                        ) : (
                          <span className="shrink-0 px-2 text-xs text-on-surface-variant">
                            Place ID required
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </SectionCardBody>
      </SectionCard>

      {/* Google Maps & Search "Book Now" Button */}
      <SectionCard>
        <SectionCardHeader
          icon={<Globe />}
          title='Google Maps & Search "Book Now" Button'
          description="Attach your live booking link directly to your Google Business Profile listing."
        />

        <SectionCardBody className="space-y-5">
          <Notice
            tone="info"
            icon={<CheckCircle2 />}
            title="What customers see on Google Search & Maps"
          >
            Local searchers see a prominent <strong>Book an appointment</strong> /{' '}
            <strong>Book online</strong> action pointing straight to your Qmova booking page.
          </Notice>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold text-on-surface">Direct Booking Links</span>
              {locations.length > 1 && (
                <Tabs
                  variant="pills"
                  aria-label="Booking link branch selector"
                  value={selectedLocationSlug}
                  onChange={setSelectedLocationSlug}
                  items={[
                    { id: 'all', label: 'All Branches' },
                    ...locations.map((loc) => ({
                      id: slugify(loc.name),
                      label: loc.name,
                    })),
                  ]}
                />
              )}
            </div>

            <div className="flex flex-col items-stretch justify-between gap-3 rounded-xl border border-border bg-surface-container-low p-3.5 sm:flex-row sm:items-center">
              <span className="flex-1 select-all break-all font-mono text-xs font-medium text-primary">
                {bookingUrl || 'https://...'}
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <CopyButton value={bookingUrl} label="Copy Link" />
                {bookingUrl && (
                  <a
                    href={bookingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface-container-lowest px-3 text-[13px] font-medium text-on-surface shadow-xs transition-colors hover:bg-surface-container-low"
                  >
                    <ExternalLink className="size-3.5" /> Preview
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <h3 className="text-xs font-semibold text-on-surface">
              3-Step Google Business Profile Setup
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="space-y-1 rounded-xl border border-border bg-surface-container-low p-3.5">
                <span className="font-mono text-[11px] font-semibold text-primary">STEP 01</span>
                <h4 className="text-xs font-semibold text-on-surface">Open Google Business</h4>
                <p className="text-xs leading-relaxed text-on-surface-variant">
                  Open{' '}
                  <a
                    href="https://business.google.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline"
                  >
                    business.google.com
                  </a>{' '}
                  and pick your venue location.
                </p>
              </div>

              <div className="space-y-1 rounded-xl border border-border bg-surface-container-low p-3.5">
                <span className="font-mono text-[11px] font-semibold text-primary">STEP 02</span>
                <h4 className="text-xs font-semibold text-on-surface">Click &ldquo;Edit Profile&rdquo;</h4>
                <p className="text-xs leading-relaxed text-on-surface-variant">
                  Open <strong>Booking links</strong> or <strong>Website</strong> under Contact info.
                </p>
              </div>

              <div className="space-y-1 rounded-xl border border-border bg-surface-container-low p-3.5">
                <span className="font-mono text-[11px] font-semibold text-primary">STEP 03</span>
                <h4 className="text-xs font-semibold text-on-surface">Paste URL &amp; Save</h4>
                <p className="text-xs leading-relaxed text-on-surface-variant">
                  Paste your copied Qmova URL and save. Google displays the button shortly after.
                </p>
              </div>
            </div>
          </div>
        </SectionCardBody>
      </SectionCard>

      {/* Sticky Save Action Bar */}
      <SectionCard className="sticky bottom-4 z-20">
        <SectionCardFooter
          hint={
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="size-4 text-success" />
              Save calendar mappings, long-wait alert threshold, and Google Place IDs.
            </span>
          }
          className="border-t-0 bg-card/95 backdrop-blur-sm"
        >
          <Button type="button" onClick={handleSave} disabled={saving} loading={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : null}
            {saving ? 'Saving changes…' : 'Save Google Suite Settings'}
          </Button>
        </SectionCardFooter>
      </SectionCard>
    </div>
  );
}
