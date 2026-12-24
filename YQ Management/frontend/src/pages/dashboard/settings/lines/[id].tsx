import React, { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, ListOrdered } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/components/AuthContext';
import { QueueHistoryTab } from '@/components/queue/QueueHistoryTab';
import { LineStatusBadge } from '@/components/settings/LineStatusBadge';
import { QueueBlockOffs } from '@/components/settings/QueueBlockOffs';
import { ServicePicker } from '@/components/settings/ServicePicker';
import SettingsLayout from '@/components/SettingsLayout';
import {
  Button,
  buttonVariants,
  EmptyState,
  Field,
  Input,
  PageHeader,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Skeleton,
  Tabs,
  fieldBase,
} from '@/components/ui';
import { fetchApi } from '@/lib/api';
import { getTenantUrl } from '@/lib/utils';

type LineTab = 'settings' | 'history';

interface LineForm {
  name: string;
  serviceIds: string[];
  /** Kept as typed. Empty means no limit. */
  limit: string;
  prefix: string;
  format: 'SEQUENTIAL' | 'RANDOM';
}

const formOf = (line: AnyFixMe): LineForm => ({
  name: line.name ?? '',
  serviceIds: (line.services ?? []).map((s: AnyFixMe) => s.id),
  limit: line.maxCapacity ? String(line.maxCapacity) : '',
  prefix: line.tokenDisplayConfig?.prefix ?? '',
  format: line.tokenDisplayConfig?.format === 'RANDOM' ? 'RANDOM' : 'SEQUENTIAL',
});

function errorsOf(form: LineForm) {
  const limit = Number(form.limit);
  return {
    name: form.name.trim() ? undefined : 'Give this line a name.',
    limit:
      !form.limit.trim() || (Number.isInteger(limit) && limit >= 1 && limit <= 10000)
        ? undefined
        : 'Enter a whole number between 1 and 10000, or leave it empty.',
    prefix: /^[A-Za-z0-9]{0,6}$/.test(form.prefix) ? undefined : 'Use up to 6 letters or numbers.',
    services: form.serviceIds.length ? undefined : 'Choose at least one service.',
  };
}

const problem = (err: unknown, fallback: string) =>
  toast.error(err instanceof Error && err.message ? err.message : fallback);

export default function LineSettings() {
  const router = useRouter();
  const id = router.query.id as string | undefined;
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<LineTab>('settings');
  const canChooseServices = user?.role !== 'MANAGER' && user?.role !== 'STAFF';

  const { data: line, isLoading } = useQuery<AnyFixMe>({
    queryKey: ['queue', id],
    queryFn: () => fetchApi(`/queue/${id}`),
    enabled: Boolean(id),
  });
  const { data: services = [] } = useQuery<AnyFixMe[]>({
    queryKey: ['services'],
    queryFn: async () => (await fetchApi('/service')) ?? [],
    enabled: canChooseServices,
  });
  const { data: tenant } = useQuery<AnyFixMe>({ queryKey: ['tenant', 'me'], queryFn: () => fetchApi('/tenant/me') });

  // The form follows the saved line until someone types in it.
  const [edited, setEdited] = useState<LineForm | null>(null);
  const saved = line ? formOf(line) : null;
  const form = edited ?? saved;
  const change = (part: Partial<LineForm>) => form && setEdited({ ...form, ...part });
  const errors = form ? errorsOf(form) : null;
  const hasErrors = Boolean(errors && Object.values(errors).some(Boolean));

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['queue', id] });
    queryClient.invalidateQueries({ queryKey: ['queues'] });
  };

  const save = useMutation({
    mutationFn: (f: LineForm) =>
      fetchApi(`/queue/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: f.name.trim(),
          maxCapacity: Number(f.limit) || 0,
          tokenDisplayConfig: { prefix: f.prefix.trim().toUpperCase(), format: f.format },
          ...(canChooseServices && { serviceIds: f.serviceIds }),
        }),
      }),
    onSuccess: async () => {
      await queryClient.refetchQueries({ queryKey: ['queue', id] });
      setEdited(null);
      refresh();
      toast.success('Saved');
    },
    onError: (err) => problem(err, 'Could not save this line'),
  });

  const setStatus = useMutation({
    mutationFn: (status: 'ACTIVE' | 'PAUSED') =>
      fetchApi(`/queue/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: (_, status) => {
      refresh();
      toast.success(status === 'ACTIVE' ? 'Customers can join again' : 'Paused. People already waiting stay in line.');
    },
    onError: (err) => problem(err, 'Could not change this line'),
  });

  if (isLoading || !id) {
    return (
      <SettingsLayout pageTitle="Line">
        <div className="w-full space-y-6">
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </SettingsLayout>
    );
  }

  if (!line || !form || !errors) {
    return (
      <SettingsLayout pageTitle="Line not found">
        <div className="mx-auto max-w-xl py-12">
          <EmptyState
            icon={<ListOrdered className="size-6" />}
            title="This line is not here"
            description="It may have been deleted, or it belongs to a branch you do not work at."
            action={
              <Link href="/dashboard/settings/lines" className={buttonVariants({ size: 'sm' })}>
                All lines
              </Link>
            }
          />
        </div>
      </SettingsLayout>
    );
  }

  const open = line.status === 'ACTIVE';
  const example = `${form.prefix.toUpperCase() || 'Q'}${form.format === 'RANDOM' ? '4821' : '001'}`;
  const screen = `${getTenantUrl(tenant?.subdomain ?? '')}/tv/${line.tenantId}?queueId=${line.id}&locationId=${line.locationId ?? ''}`;

  return (
    <SettingsLayout pageTitle={line.name}>
      <Head>
        <title>{`${line.name} | Qmova`}</title>
      </Head>

      <div className="w-full space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: 'Settings', href: '/dashboard/settings' },
            { label: 'Lines and tickets', href: '/dashboard/settings/lines' },
            { label: line.name },
          ]}
          title={line.name}
          badge={<LineStatusBadge status={line.status} />}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <a href={screen} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
                <ExternalLink className="size-4" aria-hidden="true" />
                Lobby screen
              </a>
              <Button
                type="button"
                variant={open ? 'outline' : 'success'}
                size="sm"
                onClick={() => setStatus.mutate(open ? 'PAUSED' : 'ACTIVE')}
                loading={setStatus.isPending}
              >
                {open ? 'Pause this line' : 'Open this line'}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => save.mutate(form)}
                disabled={!edited || hasErrors}
                loading={save.isPending}
              >
                Save
              </Button>
            </div>
          }
        />

        <Tabs<LineTab>
          variant="underline"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'settings', label: 'Settings' },
            { id: 'history', label: 'Past visits' },
          ]}
        />

        {tab === 'history' ? (
          <QueueHistoryTab queueId={id} />
        ) : (
          <>
            <SectionCard>
              <SectionCardHeader title="The line" />
              <SectionCardBody className="max-w-xl space-y-5">
                <Field label="Name" hint="Customers see this on their ticket and at the kiosk." error={errors.name}>
                  <Input value={form.name} maxLength={120} onChange={(e) => change({ name: e.target.value })} />
                </Field>
                {canChooseServices && (
                  <div className="space-y-1.5">
                    <ServicePicker
                      label="People in this line are here for"
                      services={services}
                      value={form.serviceIds}
                      onChange={(serviceIds) => change({ serviceIds })}
                    />
                    {errors.services && <p className="text-xs text-danger">{errors.services}</p>}
                  </div>
                )}
                <Field
                  label="Most people waiting at once"
                  hint="After this, customers are asked to try later or book a time. Your team can still add people. Leave empty for no limit."
                  error={errors.limit}
                >
                  <Input
                    inputMode="numeric"
                    value={form.limit}
                    onChange={(e) => change({ limit: e.target.value })}
                    placeholder="No limit"
                    className="max-w-40"
                  />
                </Field>
              </SectionCardBody>
            </SectionCard>

            <SectionCard>
              <SectionCardHeader title="Ticket numbers" description={`The next ticket looks like ${example}.`} />
              <SectionCardBody className="grid max-w-xl gap-5 sm:grid-cols-2">
                <Field label="Starts with" hint="Up to 6 letters or numbers." error={errors.prefix}>
                  <Input
                    value={form.prefix}
                    maxLength={6}
                    onChange={(e) => change({ prefix: e.target.value })}
                    placeholder="Q"
                    className="uppercase placeholder:normal-case"
                  />
                </Field>
                <Field label="Numbers" hint="In a random order, nobody can tell how busy you are.">
                  <select
                    value={form.format}
                    onChange={(e) => change({ format: e.target.value as LineForm['format'] })}
                    className={`${fieldBase} h-10 cursor-pointer`}
                  >
                    <option value="SEQUENTIAL">In order, starting at 1 each day</option>
                    <option value="RANDOM">Random, 4 digits</option>
                  </select>
                </Field>
              </SectionCardBody>
            </SectionCard>

            <QueueBlockOffs queueId={id} locationId={line.locationId} />
          </>
        )}
      </div>
    </SettingsLayout>
  );
}
