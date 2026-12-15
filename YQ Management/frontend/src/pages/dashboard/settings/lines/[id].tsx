import { getTenantUrl } from '@/lib/utils';
import React, { useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import AdminLayout from '@/components/AdminLayout';
import {
  Copy,
  ExternalLink,
  History,
  Link2,
  ListOrdered,
  Save,
  Settings,
  ShieldAlert,
  Tag,
  Tv,
} from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  Notice,
  PageHeader,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Skeleton,
  Switch,
  Tabs,
  fieldBase,
} from '@/components/ui';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '@/lib/api';
import { toast } from 'sonner';
import { useAuth } from '@/components/AuthContext';
import { QueueBlockOffs } from '@/components/settings/QueueBlockOffs';
import { QueueHistoryTab } from '@/components/queue/QueueHistoryTab';

type QueueTab = 'general' | 'token' | 'links' | 'history';

export default function QueueDetails() {
  const router = useRouter();
  const { id } = router.query;
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<QueueTab>('general');
  const queryClient = useQueryClient();

  const [formData, setFormData] = useState<AnyFixMe>({});

  const { data: queue = null, isLoading } = useQuery({
    queryKey: ['queue', id],
    queryFn: () => {
      if (!id) return null;
      return fetchApi(`/queue/${id}`);
    },
    enabled: !!id,
  });

  const { data: tenant = null } = useQuery({
    queryKey: ['tenant', user?.tenantId],
    queryFn: () => {
      if (!user?.tenantId) return null;
      return fetchApi(`/tenant/me`);
    },
    enabled: !!user?.tenantId,
  });

  // Reset the form when a different (or refetched) queue arrives.
  const [formSource, setFormSource] = useState<AnyFixMe>(null);
  if (queue && queue !== formSource) {
    setFormSource(queue);
    setFormData({
      name: queue.name,
      serviceIds: queue.services?.map((s: AnyFixMe) => s.id) || [],
      tokenDisplayConfig: queue.tokenDisplayConfig || { prefix: '', format: 'SEQUENTIAL' },
      formConfig: queue.formConfig || { requireEmail: false, requirePhone: false, customFields: [] },
      maxCapacity: queue.maxCapacity || 0,
    });
  }

  const updateQueueMutation = useMutation({
    mutationFn: (data: AnyFixMe) => fetchApi(`/queue/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['queue', id] });
      queryClient.invalidateQueries({ queryKey: ['queues'] });
      toast.success('Queue updated successfully');
    },
    onError: () => toast.error('Error updating queue'),
  });

  const updateStatusMutation = useMutation({
    mutationFn: (status: string) => fetchApi(`/queue/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['queue', id] });
      queryClient.invalidateQueries({ queryKey: ['queues'] });
      toast.success('Queue status updated');
    },
    onError: () => toast.error('Error updating status'),
  });

  const handleSave = () => {
    updateQueueMutation.mutate(formData);
  };

  const handleToggleStatus = () => {
    if (!queue) return;
    const newStatus = queue.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    updateStatusMutation.mutate(newStatus);
  };

  if (isLoading) {
    return (
      <AdminLayout pageTitle="Queue">
        <div className="w-full space-y-6">
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </AdminLayout>
    );
  }

  if (!queue) {
    return (
      <AdminLayout pageTitle="Queue Not Found">
        <div className="mx-auto max-w-xl py-12">
          <EmptyState
            icon={<ShieldAlert className="size-6 text-danger" />}
            title="Queue not found"
            description="This queue doesn't exist or has been deleted. You can manage active queues and linked services from the Queues overview."
            action={
              <Link href="/dashboard/settings/lines">
                <Button type="button" size="sm">
                  Back to Lines
                </Button>
              </Link>
            }
          />
        </div>
      </AdminLayout>
    );
  }

  return (
    <>
      <AdminLayout pageTitle={queue.name} pageSubtitle="Configure queue parameters">
        <Head>
          <title>{queue.name} Settings | Qmova</title>
        </Head>

        <div className="w-full space-y-6">
          <PageHeader
            breadcrumbs={[
              { label: 'Settings', href: '/dashboard/settings' },
              { label: 'Lines & Tickets', href: '/dashboard/settings/lines' },
              { label: queue.name },
            ]}
            title={
              <span className="inline-flex items-center gap-2.5">
                <ListOrdered className="size-5 text-primary" strokeWidth={1.75} />
                <span>{queue.name}</span>
              </span>
            }
            badge={
              <Badge tone={queue.status === 'ACTIVE' ? 'success' : 'warning'} dot size="sm">
                {queue.status}
              </Badge>
            }
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant={queue.status === 'ACTIVE' ? 'outline' : 'success'}
                  size="sm"
                  onClick={handleToggleStatus}
                  disabled={updateStatusMutation.isPending}
                >
                  {updateStatusMutation.isPending
                    ? 'Updating...'
                    : queue.status === 'ACTIVE'
                    ? 'Pause Queue'
                    : 'Activate Queue'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSave}
                  loading={updateQueueMutation.isPending}
                >
                  <Save className="size-4" />
                  Save Changes
                </Button>
              </div>
            }
          />

          <Tabs<QueueTab>
            variant="underline"
            value={activeTab}
            onChange={setActiveTab}
            items={[
              { id: 'general', label: 'General', icon: <Settings className="size-4" /> },
              { id: 'token', label: 'Token Settings', icon: <Tag className="size-4" /> },
              { id: 'links', label: 'Share Links', icon: <Link2 className="size-4" /> },
              { id: 'history', label: 'History', icon: <History className="size-4" /> },
            ]}
          />

          {activeTab === 'general' && (
            <SectionCard>
              <SectionCardHeader
                title="General Settings"
                description="Configure queue name, linked services, check-in rules, capacity limits, and scheduled block-offs."
              />
              <SectionCardBody className="space-y-6">
                <div className="max-w-xl space-y-5">
                  <Field label="Queue Name">
                    <Input
                      type="text"
                      value={formData.name || ''}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    />
                  </Field>

                  {(user?.role === 'SUPER_ADMIN' || user?.role === 'OWNER' || user?.role === 'ADMIN') && (
                    <Field label="Linked Service(s)">
                      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                        {tenant?.services?.map((service: AnyFixMe) => (
                          <label
                            key={service.id}
                            className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-card px-3 py-2.5 transition-colors hover:bg-muted/50"
                          >
                            <input
                              type="checkbox"
                              checked={formData.serviceIds?.includes(service.id) || false}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                const newIds = checked
                                  ? [...(formData.serviceIds || []), service.id]
                                  : (formData.serviceIds || []).filter((sid: string) => sid !== service.id);
                                setFormData({ ...formData, serviceIds: newIds });
                              }}
                              className="size-4 rounded border-border text-primary focus:ring-primary"
                            />
                            <span className="text-sm text-on-surface">{service.name}</span>
                          </label>
                        ))}
                        {(!tenant?.services || tenant.services.length === 0) && (
                          <p className="col-span-2 text-xs text-danger">
                            No services exist in this workspace. Please create a Service first.
                          </p>
                        )}
                      </div>
                    </Field>
                  )}

                  <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-muted/40 p-4">
                    <div className="space-y-0.5">
                      <label htmlFor="requireManual" className="text-sm font-medium text-on-surface cursor-pointer">
                        Require Manual Check-in
                      </label>
                      <p className="text-xs text-on-surface-variant">
                        Customers joining online must scan a QR code at the location to be marked as checked in.
                      </p>
                    </div>
                    <Switch
                      id="requireManual"
                      checked={formData.requireManualCheckIn || false}
                      onCheckedChange={(checked) => setFormData({ ...formData, requireManualCheckIn: checked })}
                    />
                  </div>

                  <Field
                    label="Maximum Capacity"
                    hint="Maximum number of people allowed in the queue at once. Leave as 0 for unlimited."
                  >
                    <Input
                      type="number"
                      min="0"
                      value={formData.maxCapacity || ''}
                      onChange={(e) => setFormData({ ...formData, maxCapacity: parseInt(e.target.value, 10) || 0 })}
                      placeholder="0 for unlimited"
                    />
                  </Field>
                </div>

                <QueueBlockOffs queueId={id as string} locationId={queue.locationId} />
              </SectionCardBody>
            </SectionCard>
          )}

          {activeTab === 'token' && (
            <SectionCard>
              <SectionCardHeader
                title="Token Display Configuration"
                description="Control ticket prefixes and numbering sequence shown on lobby screens and receipts."
              />
              <SectionCardBody>
                <div className="max-w-xl space-y-5">
                  <Field
                    label="Token Prefix"
                    hint="Prepended before the token number (e.g. PR-001)."
                  >
                    <Input
                      type="text"
                      value={formData.tokenDisplayConfig?.prefix || ''}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          tokenDisplayConfig: { ...formData.tokenDisplayConfig, prefix: e.target.value },
                        })
                      }
                      placeholder="e.g. A, PR, EX"
                      className="uppercase"
                    />
                  </Field>

                  <Field label="Number Format">
                    <select
                      value={formData.tokenDisplayConfig?.format || 'SEQUENTIAL'}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          tokenDisplayConfig: { ...formData.tokenDisplayConfig, format: e.target.value },
                        })
                      }
                      className={fieldBase}
                    >
                      <option value="SEQUENTIAL">Sequential (1, 2, 3...)</option>
                      <option value="RANDOM">Random 4-digit (e.g. 8492)</option>
                    </select>
                  </Field>
                </div>
              </SectionCardBody>
            </SectionCard>
          )}

          {activeTab === 'links' && (() => {
            const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
            const tenantUrl = tenant?.subdomain ? getTenantUrl(tenant.subdomain) : baseUrl;
            const tenantId = user?.tenantId || '';
            const links = [
              {
                icon: <Tv className="size-4 text-primary" strokeWidth={1.75} />,
                title: 'TV Lobby Display',
                description: 'Open this URL on a TV or screen share to show a live calling board for your lobby.',
                url: `${tenantUrl}/tv/${tenantId}?queueId=${queue?.id || ''}&locationId=${queue?.locationId || ''}`,
              },
            ];
            return (
              <div className="space-y-4">
                <Notice tone="info">
                  These are public URLs your customers and staff can access. Copy or open each link as needed.
                </Notice>
                {links.map((link) => (
                  <SectionCard key={link.title}>
                    <SectionCardBody className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-info-soft">
                          {link.icon}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <p className="text-sm font-semibold text-on-surface">{link.title}</p>
                          <p className="text-xs text-on-surface-variant">{link.description}</p>
                          <code className="mt-1 inline-block break-all rounded-md bg-muted px-2 py-1 font-mono text-xs text-on-surface-variant">
                            {link.url}
                          </code>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          onClick={() => {
                            navigator.clipboard.writeText(link.url);
                            toast.success('Link copied!');
                          }}
                          title="Copy link"
                          aria-label="Copy link"
                        >
                          <Copy className="size-4" />
                        </Button>
                        <a
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Button type="button" variant="outline" size="icon-sm" title="Open in new tab" aria-label="Open in new tab">
                            <ExternalLink className="size-4 text-primary" />
                          </Button>
                        </a>
                      </div>
                    </SectionCardBody>
                  </SectionCard>
                ))}
              </div>
            );
          })()}

          {activeTab === 'history' && <QueueHistoryTab queueId={id as string} />}
        </div>
      </AdminLayout>

    </>
  );
}
