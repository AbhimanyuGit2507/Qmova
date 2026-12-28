import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Calendar, Copy, ExternalLink, MapPin, Plus, Save, Star } from 'lucide-react';
import { fetchApi, getBackendUrl } from '@/lib/api';
import { cn, getTenantUrl, slugify } from '@/lib/utils';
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
  Spinner,
  fieldBase,
} from '../ui';
import { plansWithFeature } from '../billing/plan-display';
import { FeatureGuard } from '../guards/FeatureGuard';

interface Account {
  id: string;
  email: string;
  isRevoked?: boolean;
  isExpired?: boolean;
}

interface Branch {
  id: string;
  name: string;
  slug: string | null;
  googleIntegrationId: string | null;
  googlePlaceId: string | null;
  googleCalendarId: string | null;
}

interface GoogleSettings {
  tenant: {
    subdomain: string;
    enableSmartReviews: boolean;
    customPortalDomain: string | null;
    customPortalDomainStatus: string | null;
  };
  locations: Branch[];
  googleIntegrations: Account[];
}

interface CalendarItem {
  id: string;
  summary: string;
  isScopeLimited?: boolean;
  isExpired?: boolean;
  notice?: string;
  warning?: string;
}

const PLACE_ID_FINDER =
  'https://developers.google.com/maps/documentation/javascript/examples/places-placeid-finder';

const connect = () => {
  window.location.href = `${getBackendUrl()}/auth/google?intent=link_tenant`;
};

const selectClass = cn(fieldBase, 'h-10 cursor-pointer');

function CalendarSelect({
  accountId,
  value,
  onChange,
}: {
  accountId: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const { data: calendars = [], isLoading, error } = useQuery<CalendarItem[]>({
    queryKey: ['google-calendars', accountId],
    queryFn: async () => {
      const res = await fetchApi(`/integrations/google/calendars/${accountId}`);
      return Array.isArray(res) ? res : [];
    },
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  const limited = Boolean(error) || calendars.some((c) => c.isScopeLimited || c.isExpired || c.warning);

  return (
    <div>
      <Field label="Calendar">
      <select
        value={value}
        disabled={isLoading}
        onChange={(e) => onChange(e.target.value)}
        className={selectClass}
      >
        <option value="">{isLoading ? 'Loading…' : 'Main calendar'}</option>
        {calendars
          .filter((c) => c.id !== 'primary')
          .map((c) => (
            <option key={c.id} value={c.id}>
              {c.summary}
            </option>
          ))}
      </select>
      </Field>
      {limited && (
        <Notice
          tone="warning"
          className="mt-2"
          action={
            <Button type="button" variant="link" size="sm" onClick={connect}>
              Connect again
            </Button>
          }
        >
          We cannot see your other calendars. Connect again and tick every box Google shows.
        </Notice>
      )}
    </div>
  );
}

export default function GoogleBusinessSettings() {
  const { data } = useQuery<GoogleSettings>({
    queryKey: ['google-business-settings'],
    queryFn: () => fetchApi('/integrations/google/business-profile') as Promise<GoogleSettings>,
  });
  if (!data) {
    return (
      <SectionCard>
        <div className="flex h-40 items-center justify-center">
          <Spinner />
        </div>
      </SectionCard>
    );
  }
  return <GoogleForm settings={data} />;
}

function GoogleForm({ settings }: { settings: GoogleSettings }) {
  const queryClient = useQueryClient();
  const { tenant, googleIntegrations: accounts } = settings;
  const [branches, setBranches] = useState(settings.locations);
  const [removing, setRemoving] = useState<string | null>(null);
  const reload = () => queryClient.invalidateQueries({ queryKey: ['google-business-settings'] });

  const change = (id: string, patch: Partial<Branch>) =>
    setBranches((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));

  const save = useMutation({
    mutationFn: () =>
      fetchApi('/integrations/google/business-profile', {
        method: 'PATCH',
        body: JSON.stringify({
          locations: branches.map((b) => ({
            id: b.id,
            googleIntegrationId: b.googleIntegrationId || null,
            googlePlaceId: b.googlePlaceId || null,
            googleCalendarId: b.googleCalendarId || null,
          })),
        }),
      }),
    onSuccess: () => {
      reload();
      toast.success('Saved.');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Could not save. Try again.'),
  });

  const disconnect = useMutation({
    mutationFn: (id: string) => fetchApi(`/integrations/google/${id}`, { method: 'DELETE' }),
    onSuccess: (_res, id) => {
      setBranches((prev) =>
        prev.map((b) => (b.googleIntegrationId === id ? { ...b, googleIntegrationId: null, googleCalendarId: null } : b)),
      );
      setRemoving(null);
      reload();
      toast.success('Disconnected. Bookings are no longer copied to this account.');
    },
    onError: () => toast.error('Could not disconnect. Try again.'),
  });

  const ownDomain = tenant.customPortalDomainStatus === 'VERIFIED' ? tenant.customPortalDomain : null;
  const bookingLinks = [
    ...(branches.length === 1 ? [] : [{ id: 'all', name: 'All branches', path: '/booking' }]),
    ...branches.map((b) => ({ id: b.id, name: b.name, path: `/booking/${b.slug || slugify(b.name)}` })),
  ].map((l) => ({ ...l, url: getTenantUrl(tenant.subdomain, l.path, ownDomain) }));

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied.');
    } catch {
      toast.error('Could not copy. Select the link and copy it.');
    }
  };

  const connectButton = (
    <Button type="button" size="sm" variant={accounts.length ? 'outline' : 'default'} onClick={connect}>
      <Plus className="size-4" />
      {accounts.length ? 'Add an account' : 'Connect Google'}
    </Button>
  );

  return (
    <div className="space-y-6">
      <SectionCard>
        <SectionCardHeader
          icon={<Calendar strokeWidth={1.75} />}
          title="Google Calendar"
          description="Bookings appear in your calendar. When you are busy in Google, customers cannot book that time."
          actions={connectButton}
        />
        <SectionCardBody className="space-y-4">
          {accounts.length === 0 ? (
            <EmptyState
              icon={<Calendar className="size-5" />}
              title="No Google account connected"
              description="Connect the account whose calendar you use for this business."
            />
          ) : (
            <>
              {accounts.map((account) => {
                const broken = account.isRevoked || account.isExpired;
                return (
                  <div
                    key={account.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="break-all text-sm font-medium text-on-surface">{account.email}</span>
                      <Badge dot tone={broken ? 'danger' : 'success'} size="sm">
                        {broken ? 'Stopped working' : 'Connected'}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      {broken && (
                        <Button type="button" size="sm" onClick={connect}>
                          Connect again
                        </Button>
                      )}
                      {removing === account.id ? (
                        <>
                          <Button type="button" variant="ghost" size="sm" onClick={() => setRemoving(null)}>
                            Keep it
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            loading={disconnect.isPending}
                            onClick={() => disconnect.mutate(account.id)}
                          >
                            Yes, disconnect
                          </Button>
                        </>
                      ) : (
                        <Button type="button" variant="ghost" size="sm" onClick={() => setRemoving(account.id)}>
                          Disconnect
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
              {branches.map((b) => (
                <fieldset key={b.id} className="rounded-xl border border-border bg-surface-container-low/50 p-4">
                  <legend className="sr-only">{b.name}</legend>
                  <p className="mb-3 flex items-center gap-2 text-sm font-medium text-on-surface">
                    <MapPin className="size-4 text-on-surface-variant" />
                    {b.name}
                  </p>
                  <div className="grid gap-4 md:grid-cols-2">
                    <Field label="Google account">
                      <select
                        value={b.googleIntegrationId || ''}
                        onChange={(e) =>
                          change(b.id, { googleIntegrationId: e.target.value || null, googleCalendarId: null })
                        }
                        className={selectClass}
                      >
                        <option value="">Do not use a calendar</option>
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.email}
                          </option>
                        ))}
                      </select>
                    </Field>
                    {b.googleIntegrationId && (
                      <CalendarSelect
                        accountId={b.googleIntegrationId}
                        value={b.googleCalendarId || ''}
                        onChange={(next) => change(b.id, { googleCalendarId: next || null })}
                      />
                    )}
                  </div>
                </fieldset>
              ))}
              <p className="text-xs text-on-surface-variant">
                The customer&apos;s name, the service and their notes are copied to Google. Anyone who can open that calendar
                can read them.
              </p>
            </>
          )}
        </SectionCardBody>
      </SectionCard>

      <SectionCard>
        <SectionCardHeader
          icon={<Star strokeWidth={1.75} />}
          title="Google reviews"
          description="After rating a visit, customers get a link to review the branch they came to."
        />
        <SectionCardBody className="space-y-4">
          <FeatureGuard
            featureKey="reviewAuditing"
            featureName="Google reviews"
            fallback={
              <Notice
                tone="info"
                action={
                  <Link href="/dashboard/settings/billing" className="inline-flex min-h-6 items-center font-medium underline">
                    See plans
                  </Link>
                }
              >
                Asking customers for a review is not in your plan. {plansWithFeature('reviewAuditing')}
              </Notice>
            }
          >
            <Notice
              tone={tenant.enableSmartReviews ? 'success' : 'warning'}
              action={
                <Link
                  href="/dashboard/settings/workspace?tab=customer&subtab=feedback"
                  className="inline-flex min-h-6 items-center font-medium underline"
                >
                  Change
                </Link>
              }
            >
              {tenant.enableSmartReviews
                ? 'Customers are asked to rate their visit.'
                : 'Customers are not asked to rate their visit yet, so nobody sees these links.'}
            </Notice>
            {branches.map((b) => {
              const placeId = b.googlePlaceId?.trim();
              return (
                <Field
                  key={b.id}
                  label={branches.length > 1 ? `Google Place ID for ${b.name}` : 'Google Place ID'}
                  hint={
                    placeId ? (
                      <a
                        href={`https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                      >
                        Check that this opens your business <ExternalLink className="size-3" />
                      </a>
                    ) : undefined
                  }
                >
                  <Input
                    value={b.googlePlaceId || ''}
                    onChange={(e) => change(b.id, { googlePlaceId: e.target.value })}
                    placeholder="Starts with ChIJ"
                  />
                </Field>
              );
            })}
            <p className="text-sm text-on-surface-variant">
              <a
                href={PLACE_ID_FINDER}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
              >
                Find your Place ID <ExternalLink className="size-3" />
              </a>
              . Search for your business on the map and copy the code it shows.
            </p>
          </FeatureGuard>
        </SectionCardBody>
        <SectionCardFooter hint="Saves the calendars and the Place IDs.">
          <Button type="button" size="sm" loading={save.isPending} onClick={() => save.mutate()}>
            <Save className="size-3.5" />
            Save changes
          </Button>
        </SectionCardFooter>
      </SectionCard>

      <SectionCard>
        <SectionCardHeader
          icon={<MapPin strokeWidth={1.75} />}
          title="Booking button on Google Maps"
          description="People who find you on Google can book straight away."
        />
        <SectionCardBody className="space-y-5">
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-on-surface">
            <li>
              Open{' '}
              <a
                href="https://business.google.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary underline"
              >
                business.google.com
              </a>{' '}
              and choose your business.
            </li>
            <li>Choose Edit profile, then Bookings.</li>
            <li>Paste the link below and save. Google can take a day to show it.</li>
          </ol>
          <ul className="space-y-2">
            {bookingLinks.map((l) => (
              <li
                key={l.id}
                className="flex flex-col gap-2 rounded-xl border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-on-surface">{l.name}</p>
                  <a
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all text-xs text-on-surface-variant hover:underline"
                  >
                    {l.url}
                  </a>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => copy(l.url)}>
                  <Copy className="size-3.5" />
                  Copy link
                </Button>
              </li>
            ))}
          </ul>
        </SectionCardBody>
      </SectionCard>
    </div>
  );
}
