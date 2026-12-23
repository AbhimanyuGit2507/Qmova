import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Bell,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  ExternalLink,
  Loader2,
  Mail,
  MessageSquare,
  Moon,
  Receipt,
  RotateCcw,
  Save,
  Smartphone,
  Sparkles,
  Wifi,
  AlertCircle,
} from 'lucide-react';
import { fetchApi } from '@/lib/api';
import {
  eventChannels,
  LIFECYCLE_CATEGORIES,
  LIFECYCLE_MESSAGE_DEFS,
  updateOpChannels,
  type EventOverrides,
  type LifecycleMessageDef,
  type MatrixChannels,
} from '@/lib/customer-messages';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Spinner,
  Switch,
  Tabs,
  Textarea,
} from '../../ui';
import CommunicationMatrixTab from './CommunicationMatrixTab';

const OUTBOUND_CHANNELS: (keyof MatrixChannels)[] = ['webPush', 'email', 'whatsapp', 'sms'];

interface OmnichannelResponse {
  whatsapp?: Array<{ key: string; content: string; active?: boolean; isActive?: boolean }>;
  emailOverrides?: Record<string, { subject?: string; customBody?: string }>;
  pushOverrides?: Record<string, { title?: string; body?: string }>;
  pwaOverrides?: Record<string, { banner?: string }>;
  unifiedOverrides?: Record<string, { unifiedMode?: boolean; unifiedBody?: string }>;
}

interface EditorDraft {
  unifiedMode: boolean;
  unifiedBody: string;
  whatsappBody: string;
  emailSubject: string;
  emailBody: string;
  pushTitle: string;
  pushBody: string;
  pwaBanner: string;
}

function interpolatePreview(text: string, vars: Record<string, string>): string {
  return String(text || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key) => {
    return vars[key] !== undefined ? vars[key] : match;
  });
}

function resolveEventKeys(def: LifecycleMessageDef): string[] {
  return [def.templateKey, ...(def.aliases ?? [])];
}

function isEventCustomized(def: LifecycleMessageDef, templates?: OmnichannelResponse | null): boolean {
  if (!templates) return false;
  const keys = resolveEventKeys(def);
  for (const k of keys) {
    if (templates.unifiedOverrides?.[k]) return true;
    if (templates.emailOverrides?.[k]) return true;
    if (templates.pushOverrides?.[k]) return true;
    if (templates.pwaOverrides?.[k]) return true;
    if (templates.whatsapp?.some((w) => w.key === k)) return true;
  }
  return false;
}

function buildEditorDraft(def: LifecycleMessageDef, templates?: OmnichannelResponse | null): EditorDraft {
  const keys = resolveEventKeys(def);
  const waMatch = templates?.whatsapp?.find((w) => keys.includes(w.key));
  const emailMatch = keys.map((k) => templates?.emailOverrides?.[k]).find(Boolean);
  const pushMatch = keys.map((k) => templates?.pushOverrides?.[k]).find(Boolean);
  const pwaMatch = keys.map((k) => templates?.pwaOverrides?.[k]).find(Boolean);
  const unifiedMatch = keys.map((k) => templates?.unifiedOverrides?.[k]).find(Boolean);

  return {
    unifiedMode: unifiedMatch?.unifiedMode ?? true,
    unifiedBody: unifiedMatch?.unifiedBody || def.unifiedBody,
    whatsappBody: waMatch?.content || def.whatsappBody,
    emailSubject: emailMatch?.subject || def.emailSubject,
    emailBody: emailMatch?.customBody || def.emailBody,
    pushTitle: pushMatch?.title || def.pushTitle,
    pushBody: pushMatch?.body || def.pushBody,
    pwaBanner: pwaMatch?.banner || def.pwaBanner,
  };
}

export default function UnifiedMessagesStudio({
  initialEventKey,
}: {
  initialEventKey?: string;
} = {}) {
  const queryClient = useQueryClient();
  const [showAdvanced, setShowAdvanced] = useState(false);

  const initialDef = initialEventKey
    ? LIFECYCLE_MESSAGE_DEFS.find(
        (d) => d.templateKey === initialEventKey || d.id === initialEventKey || d.aliases?.includes(initialEventKey),
      ) ?? null
    : null;

  const [editingDef, setEditingDef] = useState<LifecycleMessageDef | null>(initialDef);
  const [draft, setDraft] = useState<EditorDraft>(() =>
    initialDef ? buildEditorDraft(initialDef) : buildEditorDraft(LIFECYCLE_MESSAGE_DEFS[0]),
  );
  const [draftHydratedFor, setDraftHydratedFor] = useState<string | null>(null);
  const [editorChannelTab, setEditorChannelTab] = useState<'whatsapp' | 'email' | 'push' | 'pwa'>('whatsapp');
  const [previewChannel, setPreviewChannel] = useState<'whatsapp' | 'email' | 'push' | 'pwa'>('whatsapp');

  const { data: matrix, isLoading: loadingMatrix } = useQuery<AnyFixMe>({
    queryKey: ['communication', 'matrix'],
    queryFn: () => fetchApi('/communication/matrix'),
  });

  const { data: templates, isLoading: loadingTemplates } = useQuery<OmnichannelResponse | null>({
    queryKey: ['omnichannel-templates'],
    queryFn: () => fetchApi<OmnichannelResponse>('/communication/templates/omnichannel'),
  });

  const { data: tenant } = useQuery<AnyFixMe>({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
    staleTime: 60_000,
  });

  const { data: emailSettings } = useQuery<AnyFixMe>({
    queryKey: ['communication', 'email', 'settings'],
    queryFn: () => fetchApi('/communication/email/settings'),
    staleTime: 60_000,
  });

  // Hydrate initial modal draft once templates finish loading
  if (editingDef && templates && draftHydratedFor !== editingDef.templateKey) {
    setDraft(buildEditorDraft(editingDef, templates));
    setDraftHydratedFor(editingDef.templateKey);
  }

  const saveMatrixMutation = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      fetchApi('/communication/matrix', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['communication', 'matrix'] });
      toast.success('Messaging settings updated');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Could not update messaging settings'),
  });

  const saveTemplateMutation = useMutation({
    mutationFn: async () => {
      if (!editingDef) return;
      const body = draft.unifiedMode
        ? {
            unifiedMode: true,
            unifiedBody: draft.unifiedBody,
          }
        : {
            unifiedMode: false,
            whatsappBody: draft.whatsappBody,
            emailSubject: draft.emailSubject,
            emailBody: draft.emailBody,
            pushTitle: draft.pushTitle,
            pushBody: draft.pushBody,
            pwaBanner: draft.pwaBanner,
          };
      return fetchApi(`/communication/templates/omnichannel/${encodeURIComponent(editingDef.templateKey)}`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['omnichannel-templates'] });
      toast.success(`${editingDef?.title ?? 'Message'} template saved`);
      setEditingDef(null);
      setDraftHydratedFor(null);
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Failed to save message template'),
  });

  const resetTemplateMutation = useMutation({
    mutationFn: async () => {
      if (!editingDef) return;
      return fetchApi(`/communication/templates/omnichannel/${encodeURIComponent(editingDef.templateKey)}`, {
        method: 'DELETE',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['omnichannel-templates'] });
      if (editingDef) {
        setDraft(buildEditorDraft(editingDef));
      }
      toast.success('Reset to Qmova default copy');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Failed to reset template'),
  });

  const openEditor = (def: LifecycleMessageDef) => {
    setEditingDef(def);
    setDraft(buildEditorDraft(def, templates));
    setDraftHydratedFor(templates ? def.templateKey : null);
    setEditorChannelTab('whatsapp');
    setPreviewChannel('whatsapp');
  };

  const insertToken = (token: string) => {
    if (draft.unifiedMode) {
      setDraft((d) => ({ ...d, unifiedBody: `${d.unifiedBody}${d.unifiedBody && !d.unifiedBody.endsWith(' ') ? ' ' : ''}${token}` }));
      return;
    }
    if (editorChannelTab === 'whatsapp') {
      setDraft((d) => ({ ...d, whatsappBody: `${d.whatsappBody} ${token}`.trimStart() }));
    } else if (editorChannelTab === 'email') {
      setDraft((d) => ({ ...d, emailBody: `${d.emailBody} ${token}`.trimStart() }));
    } else if (editorChannelTab === 'push') {
      setDraft((d) => ({ ...d, pushBody: `${d.pushBody} ${token}`.trimStart() }));
    } else {
      setDraft((d) => ({ ...d, pwaBanner: `${d.pwaBanner} ${token}`.trimStart() }));
    }
  };

  const sampleVars = useMemo<Record<string, string>>(
    () => ({
      patientName: 'Sarah Jenkins',
      customerName: 'Sarah Jenkins',
      ticketNumber: 'TKT-402',
      ticket_number: 'TKT-402',
      serviceName: 'Consultation & Assessment',
      service_name: 'Consultation & Assessment',
      venueName: tenant?.name || 'Main Clinic',
      venue_name: tenant?.name || 'Main Clinic',
      locationName: tenant?.name || 'Main Clinic',
      dateTime: 'Fri, Dec 18 at 10:30 AM',
      staffName: 'Dr. Elena Rostova',
      deskName: 'Room 3',
      roomName: 'Room 3',
      position: '2',
      estimatedWaitMinutes: '8',
      waitTime: '8',
      delayMinutes: '15',
      amountPaid: 'ZAR 250.00',
      invoiceNumber: 'INV-2026-0142',
      stepTitle: 'Intake & Vitals',
      trackingUrl: 'https://qmova.yqbuddy.com/t/TKT-402',
      trackingLink: 'https://qmova.yqbuddy.com/t/TKT-402',
    }),
    [tenant?.name],
  );

  if (loadingMatrix || !matrix) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }

  const overrides: EventOverrides = matrix.eventOverrides ?? {};
  const costSaver = matrix.waterfallRules?.skipWhatsAppIfTabActive !== false;
  const autoSendInvoice = matrix.autoSendInvoice !== false;
  const quietHoursEnabled = matrix.quietHours?.enabled ?? false;
  const quietStart = matrix.quietHours?.startLocalTime || '20:00';
  const quietEnd = matrix.quietHours?.endLocalTime || '07:30';

  const whatsappConnected = Boolean(tenant?.whatsappConnected);
  const emailPaused = Boolean(emailSettings?.isEmailPaused);
  const emailModeLabel =
    emailSettings?.senderMode === 'CUSTOM_SMTP'
      ? 'Custom SMTP'
      : emailSettings?.senderMode === 'CUSTOM_DOMAIN'
        ? 'Verified Domain'
        : emailSettings?.senderMode === 'CUSTOM_EMAIL'
          ? 'Verified Email'
          : 'Qmova Default';

  const toggleMasterEvent = (def: LifecycleMessageDef, next: boolean) => {
    const chPatch: Partial<MatrixChannels> = next
      ? { webPush: true, email: true, whatsapp: def.id === 'booking-cancelled' ? false : whatsappConnected || def.id === 'turn-alert' || def.id === 'booking-confirmed' || def.id === 'late-nudge' || def.id === 'walkin-created' }
      : { webPush: false, email: false, whatsapp: false, sms: false };
    saveMatrixMutation.mutate({
      eventOverrides: updateOpChannels(overrides, def.matrixOpId, chPatch),
    });
  };

  const toggleSingleChannel = (def: LifecycleMessageDef, ch: keyof MatrixChannels) => {
    const current = eventChannels(overrides, def.matrixOpId);
    saveMatrixMutation.mutate({
      eventOverrides: updateOpChannels(overrides, def.matrixOpId, { [ch]: !current[ch] }),
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. Channel Readiness Bar */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Bell className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-on-surface">Live Pass &amp; Browser Push</p>
              <p className="text-xs text-on-surface-variant">$0 cost · Instant updates</p>
            </div>
          </div>
          <Badge tone="success" size="sm">Ready</Badge>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-info/10 text-info">
              <Mail className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-on-surface">Email &amp; .ics Invites</p>
              <p className="truncate text-xs text-on-surface-variant">
                {emailPaused ? 'Paused' : emailModeLabel}
              </p>
            </div>
          </div>
          <Link
            href="/dashboard/settings/integrations?tab=email"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10"
          >
            {emailPaused ? 'Resume' : 'Setup'}
            <ExternalLink className="size-3" />
          </Link>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${
                whatsappConnected ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'
              }`}
            >
              <MessageSquare className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-on-surface">WhatsApp</p>
              <p className="truncate text-xs text-on-surface-variant">
                {whatsappConnected
                  ? tenant?.whatsappProvider === 'META_CLOUD'
                    ? 'Official WhatsApp Business'
                    : 'Linked by QR code (unofficial)'
                  : 'Not connected · Using Email/Push'}
              </p>
            </div>
          </div>
          <Link
            href="/dashboard/settings/integrations?tab=whatsapp"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10"
          >
            {whatsappConnected ? 'Manage' : 'Connect'}
            <ExternalLink className="size-3" />
          </Link>
        </div>
      </div>

      {/* 2. Global Safeguards & Invoice Delivery */}
      <SectionCard>
        <SectionCardHeader
          icon={<Sparkles className="text-primary" />}
          title="Messages & Delivery Rules"
          description="Set your global messaging habits once. Click any message below to customize its wording across all channels."
          actions={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowAdvanced((s) => !s)}
            >
              {showAdvanced ? 'Hide matrix' : 'Spend caps & matrix'}
              {showAdvanced ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </Button>
          }
        />
        <SectionCardBody className="p-0">
          <ul className="divide-y divide-border">
            <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-on-surface">Smart cost saver</p>
                <p className="text-xs text-on-surface-variant">
                  Skip paid WhatsApp alerts when the customer already has their live status ticket open.
                </p>
              </div>
              <Switch
                checked={costSaver}
                disabled={saveMatrixMutation.isPending}
                onCheckedChange={(next) =>
                  saveMatrixMutation.mutate({
                    waterfallRules: { ...matrix.waterfallRules, skipWhatsAppIfTabActive: next },
                  })
                }
                aria-label="Smart cost saver"
              />
            </li>

            <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Receipt className="size-3.5 text-primary" />
                  <p className="text-sm font-medium text-on-surface">Auto-send paid receipt &amp; tax invoice</p>
                </div>
                <p className="text-xs text-on-surface-variant">
                  Automatically send payment receipts and itemized invoices via Email &amp; WhatsApp as soon as checkout succeeds.
                </p>
              </div>
              <Switch
                checked={autoSendInvoice}
                disabled={saveMatrixMutation.isPending}
                onCheckedChange={(next) =>
                  saveMatrixMutation.mutate({ autoSendInvoice: next })
                }
                aria-label="Auto-send paid receipt and tax invoice"
              />
            </li>

            <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Moon className="size-3.5 text-on-surface-variant" />
                  <p className="text-sm font-medium text-on-surface">Quiet hours (branch timezone)</p>
                </div>
                <p className="text-xs text-on-surface-variant">
                  Pause non-urgent reminders overnight; urgent turn calls still go through.
                </p>
              </div>
              <div className="flex items-center gap-3">
                {quietHoursEnabled && (
                  <div className="flex items-center gap-1.5 text-xs">
                    <Input
                      type="time"
                      value={quietStart}
                      onChange={(e) =>
                        saveMatrixMutation.mutate({
                          quietHours: {
                            ...matrix.quietHours,
                            enabled: true,
                            startLocalTime: e.target.value,
                            endLocalTime: quietEnd,
                          },
                        })
                      }
                      className="h-8 w-28 text-xs"
                      aria-label="Quiet hours start"
                    />
                    <span className="text-on-surface-variant">to</span>
                    <Input
                      type="time"
                      value={quietEnd}
                      onChange={(e) =>
                        saveMatrixMutation.mutate({
                          quietHours: {
                            ...matrix.quietHours,
                            enabled: true,
                            startLocalTime: quietStart,
                            endLocalTime: e.target.value,
                          },
                        })
                      }
                      className="h-8 w-28 text-xs"
                      aria-label="Quiet hours end"
                    />
                  </div>
                )}
                <Switch
                  checked={quietHoursEnabled}
                  disabled={saveMatrixMutation.isPending}
                  onCheckedChange={(next) =>
                    saveMatrixMutation.mutate({
                      quietHours: {
                        ...matrix.quietHours,
                        enabled: next,
                        startLocalTime: quietStart,
                        endLocalTime: quietEnd,
                        allowUrgentTurnCallsDuringQuietHours: true,
                      },
                    })
                  }
                  aria-label="Quiet hours"
                />
              </div>
            </li>
          </ul>
        </SectionCardBody>
      </SectionCard>

      {showAdvanced && <CommunicationMatrixTab />}

      {/* 3. Grouped Lifecycle Event Cards (14 events across 4 Waitwhile-clean groups) */}
      {loadingTemplates ? (
        <div className="flex items-center gap-2 text-xs text-on-surface-variant">
          <Loader2 className="size-3.5 animate-spin" />
          Loading custom message copy...
        </div>
      ) : null}

      <div className="space-y-5">
        {LIFECYCLE_CATEGORIES.map((category) => {
          const defs = LIFECYCLE_MESSAGE_DEFS.filter((d) => d.category === category.id);
          return (
            <SectionCard key={category.id}>
              <SectionCardHeader
                title={category.label}
                description={category.description}
              />
              <SectionCardBody className="p-0">
                <ul className="divide-y divide-border">
                  {defs.map((def) => {
                    const channels = eventChannels(overrides, def.matrixOpId);
                    const isOn = OUTBOUND_CHANNELS.some((ch) => channels[ch]) || channels.socket;
                    const customized = isEventCustomized(def, templates);

                    return (
                      <li
                        key={def.id}
                        className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="pt-0.5">
                            <Switch
                              checked={OUTBOUND_CHANNELS.some((ch) => channels[ch])}
                              disabled={saveMatrixMutation.isPending}
                              onCheckedChange={(next) => toggleMasterEvent(def, next)}
                              aria-label={def.title}
                            />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-medium text-on-surface">{def.title}</p>
                              {def.hasCalendarInvite && (
                                <Badge tone="info" size="sm">
                                  <Calendar className="mr-1 size-3" />
                                  .ics invite
                                </Badge>
                              )}
                              {customized && (
                                <Badge tone="info" size="sm">
                                  Customized
                                </Badge>
                              )}
                              {!isOn && (
                                <Badge tone="neutral" size="sm">
                                  Off
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-on-surface-variant">{def.description}</p>
                          </div>
                        </div>

                        {/* Clickable Channel Pills + Edit Copy Button */}
                        <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                          <button
                            type="button"
                            onClick={() => toggleSingleChannel(def, 'socket')}
                            title="Live status page banner (always $0)"
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                              channels.socket
                                ? 'border-primary/30 bg-primary/10 text-primary'
                                : 'border-border bg-surface-container-low text-on-surface-variant opacity-60'
                            }`}
                          >
                            <Wifi className="size-3" />
                            Live $0
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleSingleChannel(def, 'webPush')}
                            title="Browser push notification ($0)"
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                              channels.webPush
                                ? 'border-primary/30 bg-primary/10 text-primary'
                                : 'border-border bg-surface-container-low text-on-surface-variant opacity-60'
                            }`}
                          >
                            <Bell className="size-3" />
                            Push
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleSingleChannel(def, 'email')}
                            title={emailPaused ? 'Email is paused in Email setup' : 'Toggle Email delivery'}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                              channels.email
                                ? 'border-info/30 bg-info/10 text-info'
                                : 'border-border bg-surface-container-low text-on-surface-variant opacity-60'
                            }`}
                          >
                            <Mail className="size-3" />
                            Email
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleSingleChannel(def, 'whatsapp')}
                            title={
                              whatsappConnected
                                ? 'Toggle WhatsApp delivery'
                                : 'WhatsApp not connected in workspace yet (messages fall back to Email/Push)'
                            }
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                              channels.whatsapp
                                ? whatsappConnected
                                  ? 'border-success/35 bg-success/10 text-success'
                                  : 'border-warning/35 bg-warning/10 text-warning'
                                : 'border-border bg-surface-container-low text-on-surface-variant opacity-60'
                            }`}
                          >
                            <MessageSquare className="size-3" />
                            WhatsApp
                            {channels.whatsapp && !whatsappConnected && (
                              <AlertCircle className="size-3" />
                            )}
                          </button>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openEditor(def)}
                            className="ml-1"
                          >
                            <Edit3 className="size-3.5" />
                            Edit
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </SectionCardBody>
            </SectionCard>
          );
        })}
      </div>

      {/* 4. Focused Split Editor Dialog */}
      <Dialog
        open={Boolean(editingDef)}
        onOpenChange={(open) => {
          if (!open) {
            setEditingDef(null);
            setDraftHydratedFor(null);
          }
        }}
        size="2xl"
        flush
      >
        <DialogHeader>
          <div className="min-w-0 pr-6">
            <DialogTitle>{editingDef?.title}</DialogTitle>
            <DialogDescription>{editingDef?.description}</DialogDescription>
          </div>
          <DialogClose />
        </DialogHeader>

        <DialogBody className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Editor Controls */}
          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Tabs
                variant="pills"
                value={draft.unifiedMode ? 'unified' : 'per-channel'}
                onChange={(v) => setDraft((d) => ({ ...d, unifiedMode: v === 'unified' }))}
                items={[
                  { id: 'unified', label: 'Single Copy (All Channels)' },
                  { id: 'per-channel', label: 'Customize per channel' },
                ]}
              />
            </div>

            {draft.unifiedMode ? (
              <div className="space-y-3">
                <Field
                  label="Unified message text"
                  hint="One message automatically adapted for WhatsApp, Email, Web Push, and the Customer Live Status Page."
                >
                  <Textarea
                    rows={7}
                    value={draft.unifiedBody}
                    onChange={(e) => setDraft((d) => ({ ...d, unifiedBody: e.target.value }))}
                    className="font-sans text-sm"
                  />
                </Field>
                {editingDef?.hasCalendarInvite && (
                  <Notice tone="info">
                    Email sends for this message automatically attach an <code>.ics</code> calendar invite and use your branded footer.
                  </Notice>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <Tabs
                  variant="underline"
                  value={editorChannelTab}
                  onChange={(v) => {
                    const ch = v as 'whatsapp' | 'email' | 'push' | 'pwa';
                    setEditorChannelTab(ch);
                    setPreviewChannel(ch);
                  }}
                  items={[
                    { id: 'whatsapp', label: 'WhatsApp' },
                    { id: 'email', label: 'Email' },
                    { id: 'push', label: 'Web Push' },
                    { id: 'pwa', label: 'Live Pass' },
                  ]}
                />

                {editorChannelTab === 'whatsapp' && (
                  <Field
                    label="WhatsApp body"
                    hint="Use *bold* for emphasis and blank lines for clean spacing."
                  >
                    <Textarea
                      rows={6}
                      value={draft.whatsappBody}
                      onChange={(e) => setDraft((d) => ({ ...d, whatsappBody: e.target.value }))}
                      className="text-sm"
                    />
                  </Field>
                )}

                {editorChannelTab === 'email' && (
                  <div className="space-y-3">
                    <Field label="Email subject">
                      <Input
                        value={draft.emailSubject}
                        onChange={(e) => setDraft((d) => ({ ...d, emailSubject: e.target.value }))}
                      />
                    </Field>
                    <Field
                      label="Email body"
                      hint={
                        editingDef?.hasCalendarInvite
                          ? 'Wrapped in your email branding with .ics calendar invite attached.'
                          : 'Wrapped in your workspace email header & footer.'
                      }
                    >
                      <Textarea
                        rows={6}
                        value={draft.emailBody}
                        onChange={(e) => setDraft((d) => ({ ...d, emailBody: e.target.value }))}
                        className="text-sm"
                      />
                    </Field>
                  </div>
                )}

                {editorChannelTab === 'push' && (
                  <div className="space-y-3">
                    <Field label="Notification title">
                      <Input
                        value={draft.pushTitle}
                        onChange={(e) => setDraft((d) => ({ ...d, pushTitle: e.target.value }))}
                      />
                    </Field>
                    <Field label="Notification body">
                      <Textarea
                        rows={3}
                        value={draft.pushBody}
                        onChange={(e) => setDraft((d) => ({ ...d, pushBody: e.target.value }))}
                      />
                    </Field>
                  </div>
                )}

                {editorChannelTab === 'pwa' && (
                  <Field
                    label="Live Ticket banner text"
                    hint="Displayed at the top of the customer's live tracking link."
                  >
                    <Textarea
                      rows={3}
                      value={draft.pwaBanner}
                      onChange={(e) => setDraft((d) => ({ ...d, pwaBanner: e.target.value }))}
                    />
                  </Field>
                )}
              </div>
            )}

            {/* Dynamic Variable Chips */}
            {editingDef?.recommendedVars?.length ? (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-on-surface-variant">Insert live customer variable</p>
                <div className="flex flex-wrap gap-1.5">
                  {editingDef.recommendedVars.map((token) => (
                    <button
                      key={token}
                      type="button"
                      onClick={() => insertToken(token)}
                      className="rounded-md border border-border bg-surface-container-low px-2 py-1 font-mono text-[11px] text-primary hover:bg-primary/10"
                    >
                      {token}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* Right: Live Multi-Channel Preview */}
          <div className="space-y-3 rounded-xl border border-border bg-surface-container-low p-4 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                <Smartphone className="size-3.5" />
                Live Preview
              </span>
              <div className="flex items-center gap-1">
                {(['whatsapp', 'email', 'push', 'pwa'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setPreviewChannel(ch)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium capitalize transition-colors ${
                      previewChannel === ch
                        ? 'bg-primary text-white'
                        : 'text-on-surface-variant hover:bg-card'
                    }`}
                  >
                    {ch === 'pwa' ? 'Live' : ch}
                  </button>
                ))}
              </div>
            </div>

            {previewChannel === 'whatsapp' && (
              <div className="rounded-xl border border-border bg-[#efeae2] p-3.5 text-zinc-900 shadow-inner dark:bg-zinc-900 dark:text-zinc-100">
                <div className="max-w-[92%] rounded-xl rounded-tl-xs bg-white p-3 text-xs leading-relaxed shadow-xs dark:bg-zinc-800">
                  <p className="mb-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    {tenant?.name || 'Your Business'}
                  </p>
                  <p className="whitespace-pre-wrap break-words">
                    {interpolatePreview(draft.unifiedMode ? draft.unifiedBody : draft.whatsappBody, sampleVars)}
                  </p>
                  <p className="mt-1.5 text-right text-[10px] text-zinc-400">10:30 AM ✓✓</p>
                </div>
              </div>
            )}

            {previewChannel === 'email' && (
              <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
                <div
                  className="px-4 py-2.5 text-xs font-semibold text-white"
                  style={{ backgroundColor: tenant?.branding?.brandColor || '#2563eb' }}
                >
                  {tenant?.name || 'Your Business'}
                </div>
                <div className="space-y-2 p-4 text-xs">
                  <p className="font-semibold text-on-surface">
                    {interpolatePreview(
                      draft.unifiedMode ? editingDef?.emailSubject || draft.emailSubject : draft.emailSubject,
                      sampleVars,
                    )}
                  </p>
                  <p className="whitespace-pre-wrap break-words leading-relaxed text-on-surface-variant">
                    {interpolatePreview(draft.unifiedMode ? draft.unifiedBody : draft.emailBody, sampleVars)}
                  </p>
                  {editingDef?.hasCalendarInvite && (
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-container-low px-2.5 py-1 text-[11px] font-medium text-on-surface">
                      <Calendar className="size-3 text-primary" />
                      invite.ics attached
                    </div>
                  )}
                </div>
              </div>
            )}

            {previewChannel === 'push' && (
              <div className="rounded-xl border border-border bg-card p-3.5 shadow-sm">
                <div className="flex items-start gap-2.5">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                    <Bell className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <p className="truncate text-xs font-semibold text-on-surface">
                        {interpolatePreview(
                          draft.unifiedMode ? editingDef?.pushTitle || draft.pushTitle : draft.pushTitle,
                          sampleVars,
                        )}
                      </p>
                      <span className="text-[10px] text-on-surface-variant">now</span>
                    </div>
                    <p className="mt-0.5 line-clamp-3 text-xs text-on-surface-variant">
                      {interpolatePreview(draft.unifiedMode ? draft.unifiedBody : draft.pushBody, sampleVars)}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {previewChannel === 'pwa' && (
              <div className="rounded-xl border border-primary/30 bg-primary/10 p-3.5 text-xs text-on-surface">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                  <p className="whitespace-pre-wrap leading-relaxed">
                    {interpolatePreview(draft.unifiedMode ? draft.unifiedBody : draft.pwaBanner, sampleVars)}
                  </p>
                </div>
              </div>
            )}
          </div>
        </DialogBody>

        <DialogFooter className="justify-between">
          <Button
            type="button"
            variant="ghost"
            disabled={
              resetTemplateMutation.isPending ||
              saveTemplateMutation.isPending ||
              !(editingDef && isEventCustomized(editingDef, templates))
            }
            onClick={() => resetTemplateMutation.mutate()}
          >
            {resetTemplateMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <RotateCcw className="size-4" />
            )}
            Reset to Default
          </Button>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setEditingDef(null);
                setDraftHydratedFor(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={saveTemplateMutation.isPending}
              onClick={() => saveTemplateMutation.mutate()}
            >
              {saveTemplateMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              Save Changes
            </Button>
          </div>
        </DialogFooter>
      </Dialog>
    </div>
  );
}
