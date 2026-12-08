import { getTenantUrl, cn } from '../../../../lib/utils';
import React, { useState, useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import AdminLayout from '../../../../components/AdminLayout';
import {
  Activity,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  History,
  Link2,
  ListOrdered,
  LogIn,
  Play,
  Save,
  Settings,
  ShieldAlert,
  Tag,
  Tv,
  User,
  Users,
  XCircle,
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
} from '../../../../components/ui';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../../../lib/api';
import { useSocket } from '../../../../components/SocketProvider';
import { toast } from 'sonner';
import { WhatsAppChatPanel } from '../../../../components/WhatsAppChatPanel';
import { useAuth } from '../../../../components/AuthContext';
import { PremiumFeatureGate } from '../../../../components/PremiumFeatureGate';
import { CancelBookingModal } from '../../../../components/modals/CancelBookingModal';
import { QueueBlockOffs } from '../../../../components/settings/QueueBlockOffs';
import { QueueHistoryTab } from '../../../../components/queue/QueueHistoryTab';

type QueueTab = 'board' | 'general' | 'token' | 'links' | 'history';

export default function QueueDetails() {
  const router = useRouter();
  const { id } = router.query;
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<QueueTab>('board');
  const [selectedToken, setSelectedToken] = useState<AnyFixMe | null>(null);
  const queryClient = useQueryClient();

  const [formData, setFormData] = useState<AnyFixMe>({});
  const [cancelModal, setCancelModal] = useState<{ open: boolean; token: AnyFixMe | null }>({ open: false, token: null });
  const [transferTokenId, setTransferTokenId] = useState<string | null>(null);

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

  const { data: tokens = [] } = useQuery({
    queryKey: ['queue', id, 'tokens'],
    queryFn: () => fetchApi(`/queue/${id}/tokens`),
    enabled: !!id && activeTab === 'board',
  });

  const { data: allQueues } = useQuery({
    queryKey: ['queues'],
    queryFn: () => fetchApi('/queue'),
  });

  useEffect(() => {
    if (queue) {
      setFormData({
        name: queue.name,
        serviceIds: queue.services?.map((s: AnyFixMe) => s.id) || [],
        tokenDisplayConfig: queue.tokenDisplayConfig || { prefix: '', format: 'SEQUENTIAL' },
        formConfig: queue.formConfig || { requireEmail: false, requirePhone: false, customFields: [] },
        maxCapacity: queue.maxCapacity || 0,
      });
    }
  }, [queue]);

  const { socket } = useSocket();

  useEffect(() => {
    if (!id || !user?.tenantId || !socket) return;

    socket.emit('joinQueueRoom', id);

    const invalidateTokens = () => {
      queryClient.invalidateQueries({ queryKey: ['queue', id, 'tokens'] });
    };

    socket.on('visit_created', invalidateTokens);
    socket.on('visit_called', invalidateTokens);
    socket.on('visit_completed', invalidateTokens);
    socket.on('visit_missed', invalidateTokens);
    socket.on('visit_checked_in', invalidateTokens);
    socket.on('queue_status_changed', () => {
      queryClient.invalidateQueries({ queryKey: ['queue', id] });
    });

    return () => {
      socket.off('visit_created', invalidateTokens);
      socket.off('visit_called', invalidateTokens);
      socket.off('visit_completed', invalidateTokens);
      socket.off('visit_missed', invalidateTokens);
      socket.off('visit_checked_in', invalidateTokens);
      socket.off('queue_status_changed');
    };
  }, [id, user?.tenantId, queryClient, socket]);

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

  const advanceTurnMutation = useMutation({
    mutationFn: () => fetchApi(`/queue/${id}/advance`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['queue', id, 'tokens'] }),
    onError: () => toast.error('Failed to call next patient'),
  });

  const completeTokenMutation = useMutation({
    mutationFn: (tokenId: string) => fetchApi(`/queue/tokens/${tokenId}/complete`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['queue', id, 'tokens'] }),
    onError: () => toast.error('Failed to complete token'),
  });

  const skipTokenMutation = useMutation({
    mutationFn: (tokenId: string) => fetchApi(`/queue/tokens/${tokenId}/skip`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['queue', id, 'tokens'] }),
    onError: () => toast.error('Failed to skip token'),
  });

  const checkInTokenMutation = useMutation({
    mutationFn: (tokenId: string) => fetchApi(`/visits/${tokenId}/checkin`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['queue', id, 'tokens'] }),
    onError: () => toast.error('Failed to check in patient'),
  });

  const startTokenMutation = useMutation({
    mutationFn: (tokenId: string) => fetchApi(`/visits/${tokenId}/start`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['queue', id, 'tokens'] }),
    onError: () => toast.error('Failed to start serving patient'),
  });

  const cancelTokenMutation = useMutation({
    mutationFn: ({ tokenId, reason, notes }: { tokenId: string; reason: string; notes: string }) =>
      fetchApi(`/visits/${tokenId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ cancelledBy: 'MANAGER', cancelReason: `${reason}${notes ? ': ' + notes : ''}` }),
      }),
    onSuccess: () => {
      toast.success('Booking cancelled');
      setCancelModal({ open: false, token: null });
      queryClient.invalidateQueries({ queryKey: ['queue', id, 'tokens'] });
    },
    onError: () => toast.error('Failed to cancel booking'),
  });

  const transferTokenMutation = useMutation({
    mutationFn: ({ tokenId, nextQueueId }: { tokenId: string; nextQueueId: string }) =>
      fetchApi(`/visits/${tokenId}/transfer`, {
        method: 'POST',
        body: JSON.stringify({ nextQueueId }),
      }),
    onSuccess: () => {
      toast.success('Patient transferred successfully');
      queryClient.invalidateQueries({ queryKey: ['queue', id, 'tokens'] });
      setTransferTokenId(null);
    },
    onError: (err: AnyFixMe) => {
      const msg = err?.message || err?.response?.data?.message || 'Failed to transfer token';
      toast.error(msg, { duration: 6000 });
    },
  });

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
              <Link href="/dashboard/queues">
                <Button type="button" size="sm">
                  Go to Queues
                </Button>
              </Link>
            }
          />
        </div>
      </AdminLayout>
    );
  }

  const waitingCount = tokens.filter((t: AnyFixMe) => t.currentState === 'WAITING').length;

  return (
    <>
      <AdminLayout pageTitle={queue.name} pageSubtitle="Configure queue parameters">
        <Head>
          <title>{queue.name} Settings | Qmova</title>
        </Head>

        <div className="w-full space-y-6">
          <PageHeader
            breadcrumbs={[
              { label: 'Queues', href: '/dashboard/queues' },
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
              { id: 'board', label: 'Waitlist Board', icon: <Activity className="size-4" />, badge: tokens.length },
              { id: 'general', label: 'General', icon: <Settings className="size-4" /> },
              { id: 'token', label: 'Token Settings', icon: <Tag className="size-4" /> },
              { id: 'links', label: 'Share Links', icon: <Link2 className="size-4" /> },
              { id: 'history', label: 'History', icon: <History className="size-4" /> },
            ]}
          />

          {activeTab === 'board' && (
            <div className="flex flex-col items-start gap-6 md:flex-row">
              <div className="min-w-0 flex-1 space-y-5 w-full">
                <SectionCard>
                  <SectionCardBody className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                      <h2 className="text-base font-semibold text-on-surface">Active Waitlist</h2>
                      <p className="mt-0.5 text-xs text-on-surface-variant">
                        {tokens.length} customer{tokens.length !== 1 ? 's' : ''} currently tracked ({waitingCount} waiting)
                      </p>
                    </div>
                    <Button
                      type="button"
                      onClick={() => advanceTurnMutation.mutate()}
                      disabled={advanceTurnMutation.isPending || waitingCount === 0}
                      loading={advanceTurnMutation.isPending}
                    >
                      Call Next Patient
                    </Button>
                  </SectionCardBody>
                </SectionCard>

                <div
                  className={cn(
                    'grid gap-4',
                    selectedToken ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
                  )}
                >
                  {tokens.map((token: AnyFixMe) => {
                    const isSelected = selectedToken?.id === token.id;
                    const isInService = token.currentState === 'IN_SERVICE';
                    return (
                      <SectionCard
                        key={token.id}
                        onClick={() => setSelectedToken(isSelected ? null : token)}
                        className={cn(
                          'relative cursor-pointer overflow-hidden transition-colors hover:border-primary/40',
                          isSelected && 'border-primary ring-2 ring-primary/20',
                          isInService && !isSelected && 'border-primary/60',
                        )}
                      >
                        {isInService && (
                          <div className="h-0.5 w-full bg-primary" />
                        )}
                        <SectionCardBody className="space-y-4">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-mono text-xl font-bold tracking-tight tabular-nums text-on-surface">
                              {token.displayId}
                            </span>
                            <Badge tone={isInService ? 'info' : 'warning'} size="sm">
                              {token.currentState}
                            </Badge>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
                              <User className="size-4 text-on-surface-variant" strokeWidth={1.75} />
                              <span className="truncate">{token.metadata?.customerName || 'Walk-in Customer'}</span>
                            </div>
                            <div className="flex items-center gap-2 font-mono text-xs text-on-surface-variant tabular-nums">
                              <Clock className="size-3.5 text-on-surface-variant" strokeWidth={1.75} />
                              Joined: {new Date(token.waitingStart || token.createdAt).toLocaleTimeString()}
                            </div>
                          </div>

                          {isInService && (
                            <div className="space-y-2 border-t border-border pt-3" onClick={(e) => e.stopPropagation()}>
                              <div className="flex gap-2">
                                <Button
                                  type="button"
                                  variant="success"
                                  size="sm"
                                  className="flex-1"
                                  onClick={() => completeTokenMutation.mutate(token.id)}
                                  disabled={completeTokenMutation.isPending}
                                >
                                  <CheckCircle2 className="size-3.5" />
                                  Complete
                                </Button>
                                <Button
                                  type="button"
                                  variant="destructive-soft"
                                  size="sm"
                                  className="flex-1"
                                  onClick={() => skipTokenMutation.mutate(token.id)}
                                  disabled={skipTokenMutation.isPending}
                                >
                                  <XCircle className="size-3.5" />
                                  Skip
                                </Button>
                              </div>

                              {transferTokenId === token.id ? (
                                <div className="flex gap-2">
                                  <select
                                    className={cn(fieldBase, 'h-9 flex-1 text-xs')}
                                    onChange={(e) => {
                                      if (e.target.value) {
                                        transferTokenMutation.mutate({ tokenId: token.id, nextQueueId: e.target.value });
                                      }
                                    }}
                                    defaultValue=""
                                  >
                                    <option value="" disabled>
                                      Select Queue
                                    </option>
                                    {allQueues
                                      ?.filter((q: AnyFixMe) => q.id !== queue.id)
                                      .map((q: AnyFixMe) => (
                                        <option key={q.id} value={q.id}>
                                          {q.name}
                                        </option>
                                      ))}
                                  </select>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setTransferTokenId(null)}
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              ) : (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  block
                                  onClick={() => setTransferTokenId(token.id)}
                                >
                                  <ArrowLeftRight className="size-3.5" />
                                  Transfer Queue
                                </Button>
                              )}
                            </div>
                          )}

                          {(token.currentState === 'CREATED' ||
                            token.currentState === 'SCHEDULED' ||
                            token.currentState === 'WAITING' ||
                            token.currentState === 'CHECKED_IN') && (
                            <div className="flex gap-2 border-t border-border pt-3" onClick={(e) => e.stopPropagation()}>
                              {token.currentState !== 'WAITING' && token.currentState !== 'CHECKED_IN' && (
                                <Button
                                  type="button"
                                  size="sm"
                                  className="flex-1"
                                  onClick={() => checkInTokenMutation.mutate(token.id)}
                                  disabled={checkInTokenMutation.isPending}
                                >
                                  <LogIn className="size-3.5" />
                                  Check In
                                </Button>
                              )}
                              {(token.currentState === 'WAITING' || token.currentState === 'CHECKED_IN') && (
                                <Button
                                  type="button"
                                  size="sm"
                                  className="flex-1"
                                  onClick={() => startTokenMutation.mutate(token.id)}
                                  disabled={startTokenMutation.isPending}
                                >
                                  <Play className="size-3.5" />
                                  Call Next
                                </Button>
                              )}
                              <Button
                                type="button"
                                variant="destructive-soft"
                                size="icon-sm"
                                onClick={() => setCancelModal({ open: true, token })}
                                disabled={cancelTokenMutation.isPending}
                                title="Cancel Booking"
                                aria-label="Cancel Booking"
                              >
                                <XCircle className="size-4" />
                              </Button>
                            </div>
                          )}
                        </SectionCardBody>
                      </SectionCard>
                    );
                  })}

                  {tokens.length === 0 && (
                    <div className="col-span-full">
                      <EmptyState
                        icon={<Users className="size-6" />}
                        title="No active tokens in queue"
                        description="Waiting and active customer passes will appear here in real time."
                      />
                    </div>
                  )}
                </div>
              </div>

              {selectedToken && (
                <div
                  className="w-full shrink-0 md:sticky md:top-4 md:w-[340px] lg:w-[360px]"
                  style={{ height: 'calc(100vh - 220px)' }}
                >
                  <PremiumFeatureGate
                    featureKey="whatsappNotifications"
                    featureName="WhatsApp Chat"
                    description="Communicate directly with patients in the queue via WhatsApp."
                  >
                    <WhatsAppChatPanel
                      tokenId={selectedToken.id}
                      customerName={selectedToken.customerName}
                      customerPhone={selectedToken.customerPhone}
                      queueName={queue.name}
                      onClose={() => setSelectedToken(null)}
                    />
                  </PremiumFeatureGate>
                </div>
              )}
            </div>
          )}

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

      <CancelBookingModal
        isOpen={cancelModal.open}
        onClose={() => setCancelModal({ open: false, token: null })}
        onConfirm={(reason, notes) => {
          if (cancelModal.token) {
            cancelTokenMutation.mutate({ tokenId: cancelModal.token.id, reason, notes });
          }
        }}
        isPending={cancelTokenMutation.isPending}
        customerName={cancelModal.token?.metadata?.customerName || cancelModal.token?.customer?.name}
        serviceName={cancelModal.token?.service?.name}
        scheduledTime={cancelModal.token?.scheduledTime ? new Date(cancelModal.token.scheduledTime).toLocaleString() : undefined}
      />
    </>
  );
}
