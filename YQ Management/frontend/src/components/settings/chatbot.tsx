import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Calendar,
  Clock,
  CreditCard,
  Loader2,
  Mic,
  MoreVertical,
  Phone,
  Save,
  Smile,
  Smartphone,
  Sparkles,
  Users,
  Video,
  Zap,
} from 'lucide-react';
import { fetchApi } from '../../lib/api';
import { cn } from '@/lib/utils';
import { FeatureGuard } from '../guards/FeatureGuard';
import {
  Badge,
  Button,
  Field,
  Input,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Switch,
  Textarea,
  fieldBase,
} from '../ui';

interface ChatbotConfig {
  botName: string;
  agentName: string;
  fallbackAgentId?: string;
  fallbackAgentType?: 'USER' | 'STAFF' | 'DEFAULT';
  fallbackAgentRole?: string;
  fallbackAgentEmail?: string;
  fallbackAgentPhone?: string;
  welcomeMessage: string;
  booking: {
    enabled: boolean;
    mode: 'BOTH' | 'WALKIN_ONLY' | 'APPOINTMENT_ONLY';
    requireName: boolean;
    offerMenuAddons: boolean;
  };
  payments: {
    enabled: boolean;
    mode: 'BOTH' | 'STRIPE_ONLY' | 'COUNTER_ONLY';
    requirePaymentForBooking: boolean;
  };
  quickReplies: {
    status: boolean;
    cancel: boolean;
    human: boolean;
    booking: boolean;
    checkin: boolean;
    pay: boolean;
  };
  sessionTimeoutMinutes: number;
  humanHandoverHours: number;
}

const DEFAULT_CONFIG: ChatbotConfig = {
  botName: 'Qmova Assistant',
  agentName: 'Support Team',
  fallbackAgentId: undefined,
  fallbackAgentType: 'DEFAULT',
  fallbackAgentRole: 'Shared Team Pool',
  welcomeMessage: 'Hi there! I am your automated assistant. How can I help you today?',
  booking: {
    enabled: true,
    mode: 'BOTH',
    requireName: true,
    offerMenuAddons: true,
  },
  payments: {
    enabled: true,
    mode: 'BOTH',
    requirePaymentForBooking: false,
  },
  quickReplies: {
    status: true,
    cancel: true,
    human: true,
    booking: true,
    checkin: true,
    pay: true,
  },
  sessionTimeoutMinutes: 30,
  humanHandoverHours: 12,
};

export default function ChatbotSettings() {
  const queryClient = useQueryClient();
  const { data: tenant, isLoading } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
  });

  const { data: staffList = [] } = useQuery({
    queryKey: ['staff'],
    queryFn: () => fetchApi('/staff'),
  });

  const { data: usersList = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => fetchApi('/users'),
  });

  const { data: paymentStatus } = useQuery({
    queryKey: ['tenant-payment-status'],
    queryFn: () => fetchApi('/tenant-payments/status'),
  });

  const [chatbotEnabled, setChatbotEnabled] = useState(false);
  const [config, setConfig] = useState<ChatbotConfig>(DEFAULT_CONFIG);

  const agentCandidates = useMemo(() => {
    const list: Array<{
      key: string;
      id?: string;
      name: string;
      role: string;
      email?: string;
      phone?: string;
      type: 'USER' | 'STAFF' | 'DEFAULT';
    }> = [
      {
        key: 'default',
        name: 'Support Team',
        role: 'Shared Team Pool (Unassigned)',
        type: 'DEFAULT',
      },
    ];

    const seenEmails = new Set<string>();

    (usersList || []).forEach((u: AnyFixMe) => {
      if (u.email) seenEmails.add(u.email.toLowerCase());
      const roleLabel =
        u.role === 'OWNER'
          ? 'Owner'
          : u.role === 'SUPER_ADMIN'
          ? 'Super Admin'
          : u.role === 'ADMIN'
          ? 'Admin'
          : u.role === 'MANAGER'
          ? 'Manager'
          : 'Staff';

      list.push({
        key: `user_${u.id}`,
        id: u.id,
        name: u.name || u.email,
        role: roleLabel,
        email: u.email,
        phone: u.phone,
        type: 'USER',
      });
    });

    (staffList || []).forEach((s: AnyFixMe) => {
      if (s.email && seenEmails.has(s.email.toLowerCase())) return;
      list.push({
        key: `staff_${s.id}`,
        id: s.id,
        name: s.name,
        role: s.title || 'Service Staff',
        email: s.email,
        phone: s.phone,
        type: 'STAFF',
      });
    });

    return list;
  }, [usersList, staffList]);

  const selectedCandidate = useMemo(() => {
    if (config.fallbackAgentId) {
      const match = agentCandidates.find((c) => c.id === config.fallbackAgentId);
      if (match) return match;
    }
    if (config.agentName && config.agentName !== 'Support Team') {
      const match = agentCandidates.find(
        (c) => c.name.toLowerCase() === config.agentName.toLowerCase(),
      );
      if (match) return match;
    }
    return agentCandidates[0];
  }, [agentCandidates, config.fallbackAgentId, config.agentName]);

  const handleAgentSelect = (key: string) => {
    const candidate = agentCandidates.find((c) => c.key === key) || agentCandidates[0];
    setConfig((prev) => ({
      ...prev,
      agentName: candidate.name,
      fallbackAgentId: candidate.type === 'DEFAULT' ? undefined : candidate.id,
      fallbackAgentType: candidate.type,
      fallbackAgentRole: candidate.type === 'DEFAULT' ? undefined : candidate.role,
      fallbackAgentEmail: candidate.email,
      fallbackAgentPhone: candidate.phone,
    }));
  };

  // Load the saved settings into the form whenever the tenant record changes.
  const [loadedTenant, setLoadedTenant] = useState<unknown>(null);
  if (tenant !== loadedTenant) {
    setLoadedTenant(tenant);
    if (tenant) {
      setChatbotEnabled(tenant.chatbotEnabled ?? false);
      if (tenant.chatbotConfig) {
        const c = tenant.chatbotConfig as AnyFixMe;
        setConfig({
          botName: c.botName || 'Qmova Assistant',
          agentName: c.agentName || 'Support Team',
          fallbackAgentId: c.fallbackAgentId || undefined,
          fallbackAgentType: c.fallbackAgentType || 'DEFAULT',
          fallbackAgentRole: c.fallbackAgentRole || undefined,
          fallbackAgentEmail: c.fallbackAgentEmail || undefined,
          fallbackAgentPhone: c.fallbackAgentPhone || undefined,
          welcomeMessage:
            c.welcomeMessage || 'Hi there! I am your automated assistant. How can I help you today?',
          booking: {
            enabled: c.booking?.enabled ?? (c.quickReplies?.booking !== false),
            mode: c.booking?.mode || 'BOTH',
            requireName: c.booking?.requireName ?? true,
            offerMenuAddons: c.booking?.offerMenuAddons ?? true,
          },
          payments: {
            enabled: c.payments?.enabled ?? true,
            mode: c.payments?.mode || 'BOTH',
            requirePaymentForBooking: c.payments?.requirePaymentForBooking ?? false,
          },
          quickReplies: {
            status: c.quickReplies?.status !== false,
            cancel: c.quickReplies?.cancel !== false,
            human: c.quickReplies?.human !== false,
            booking: c.quickReplies?.booking !== false,
            checkin: c.quickReplies?.checkin ?? true,
            pay: c.quickReplies?.pay ?? true,
          },
          sessionTimeoutMinutes: Number(c.sessionTimeoutMinutes) || 30,
          humanHandoverHours: Number(c.humanHandoverHours) || 12,
        });
      }
    }
  }

  const updateMutation = useMutation({
    mutationFn: (data: AnyFixMe) =>
      fetchApi(`/tenant/${tenant?.id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      toast.success('WhatsApp Chatbot settings saved successfully');
    },
    onError: () => toast.error('Failed to save settings'),
  });

  const handleSave = () => {
    updateMutation.mutate({
      chatbotEnabled,
      chatbotConfig: config,
    });
  };

  const simulatedMenu = useMemo(() => {
    let index = 1;
    const lines: string[] = [];
    if (config.quickReplies.status) lines.push(`${index++}. Check Status`);
    if (config.quickReplies.human) lines.push(`${index++}. Chat with Human`);
    if (config.quickReplies.booking && config.booking.enabled) {
      lines.push(`${index++}. Book a Service / Join Line`);
    }
    if (config.quickReplies.checkin) lines.push(`${index++}. Appointment Check-In`);
    if (config.quickReplies.pay) lines.push(`${index++}. Pay Outstanding Balance`);
    if (config.quickReplies.cancel) lines.push(`${index++}. Cancel Ticket`);
    return lines;
  }, [config.quickReplies, config.booking.enabled]);

  const waConnected = Boolean(tenant?.whatsappConnected || tenant?.metaCloudPhoneNumberId);
  const onlinePayActive = Boolean(
    paymentStatus?.chargesEnabled ||
      paymentStatus?.paystackSubaccountCode ||
      paymentStatus?.activeProvider === 'paystack',
  );

  return (
    <div id="chatbot-settings" className="space-y-6">
      <SectionCard>
        <SectionCardHeader
          icon={<Bot />}
          title="AI Assistant & WhatsApp Chatbot"
          description="Configure conversational bookings, automated payment links, and quick replies."
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge dot tone={waConnected ? 'success' : 'warning'}>
                {waConnected
                  ? `WhatsApp Connected${tenant?.whatsappPhone ? `: ${tenant.whatsappPhone}` : ''}`
                  : 'WhatsApp Disconnected'}
              </Badge>
              {!waConnected && (
                <button
                  type="button"
                  onClick={() => document.getElementById('wa-step-1')?.scrollIntoView({ behavior: 'smooth' })}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Connect above <ArrowRight className="size-3.5" />
                </button>
              )}
            </div>
          }
        />

        <SectionCardBody>
          <FeatureGuard
            featureKey="whatsappChatbot"
            featureName="AI WhatsApp Chatbot"
            description="Automate your waiting room with a 2-way conversational bot that handles service bookings, status checks, cancellations, and payments."
          >
            {isLoading ? (
              <div className="flex items-center justify-center py-12 text-on-surface-variant">
                <Loader2 className="size-6 animate-spin" />
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-surface-container-low p-4">
                  <div className="flex items-center gap-3.5">
                    <div
                      className={cn(
                        'flex size-10 shrink-0 items-center justify-center rounded-lg border transition-colors',
                        chatbotEnabled
                          ? 'border-primary/20 bg-info-soft text-primary'
                          : 'border-border bg-surface-container text-on-surface-variant',
                      )}
                    >
                      <Bot className="size-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-on-surface">
                        Enable WhatsApp Chatbot
                      </h3>
                      <p className="text-xs text-on-surface-variant">
                        Allows the bot to parse and respond to inbound WhatsApp messages on your
                        business line.
                      </p>
                    </div>
                  </div>

                  <Switch
                    checked={chatbotEnabled}
                    aria-label="Enable WhatsApp Chatbot"
                    onCheckedChange={(newValue) => {
                      setChatbotEnabled(newValue);
                      updateMutation.mutate({
                        chatbotEnabled: newValue,
                        chatbotConfig: config,
                      });
                    }}
                  />
                </div>

                <div
                  className={cn(
                    'grid grid-cols-1 gap-6 transition-opacity lg:grid-cols-12',
                    !chatbotEnabled && 'pointer-events-none opacity-50',
                  )}
                >
                  {/* Configuration Column */}
                  <div className="space-y-5 lg:col-span-7">
                    <SectionCard>
                      <SectionCardHeader icon={<Sparkles />} title="Bot Persona & Identity" />
                      <SectionCardBody className="space-y-4">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <Field label="Bot Display Name">
                            <Input
                              type="text"
                              value={config.botName}
                              onChange={(e) => setConfig({ ...config, botName: e.target.value })}
                            />
                          </Field>

                          <Field
                            label="Fallback Human Agent"
                            hint={
                              selectedCandidate.type === 'DEFAULT'
                                ? 'Shared pool routing'
                                : `Role: ${selectedCandidate.role}`
                            }
                          >
                            <select
                              value={selectedCandidate.key}
                              onChange={(e) => handleAgentSelect(e.target.value)}
                              className={cn(fieldBase, 'h-9 cursor-pointer')}
                            >
                              <optgroup label="Default / Shared Pool">
                                <option value="default">
                                  Support Team (Shared Pool — Unassigned)
                                </option>
                              </optgroup>
                              {agentCandidates.filter((c) => c.type === 'USER').length > 0 && (
                                <optgroup label="Platform Team (Owner, Admin, Manager, Staff)">
                                  {agentCandidates
                                    .filter((c) => c.type === 'USER')
                                    .map((candidate) => (
                                      <option key={candidate.key} value={candidate.key}>
                                        {candidate.name} ({candidate.role}){' '}
                                        {candidate.email ? `• ${candidate.email}` : ''}
                                      </option>
                                    ))}
                                </optgroup>
                              )}
                              {agentCandidates.filter((c) => c.type === 'STAFF').length > 0 && (
                                <optgroup label="On-Ground Service Staff">
                                  {agentCandidates
                                    .filter((c) => c.type === 'STAFF')
                                    .map((candidate) => (
                                      <option key={candidate.key} value={candidate.key}>
                                        {candidate.name} ({candidate.role})
                                      </option>
                                    ))}
                                </optgroup>
                              )}
                            </select>
                          </Field>
                        </div>

                        <div className="space-y-3 rounded-lg border border-border bg-surface-container-low p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="flex size-8 items-center justify-center rounded-full bg-info-soft text-xs font-semibold uppercase text-primary">
                                {selectedCandidate.type === 'DEFAULT' ? (
                                  <Users className="size-4" />
                                ) : (
                                  selectedCandidate.name.slice(0, 2).toUpperCase()
                                )}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-medium text-on-surface">
                                    {selectedCandidate.name}
                                  </span>
                                  <Badge tone="info" size="sm">
                                    {selectedCandidate.role}
                                  </Badge>
                                </div>
                                <p className="text-xs text-on-surface-variant">
                                  {selectedCandidate.email ||
                                    selectedCandidate.phone ||
                                    'Designated customer care recipient'}
                                </p>
                              </div>
                            </div>

                            <Badge dot tone="success" size="sm">
                              {selectedCandidate.type === 'DEFAULT'
                                ? 'Pool Fallback Active'
                                : 'Dedicated Fallback Agent'}
                            </Badge>
                          </div>

                          <div className="rounded-lg border border-border bg-card p-3 text-xs leading-relaxed text-on-surface-variant">
                            <p className="mb-1 flex items-center gap-1.5 font-medium text-on-surface">
                              <Sparkles className="size-3.5 text-primary" />
                              Handover Routing & Customer Greeting
                            </p>
                            <p className="italic">
                              {selectedCandidate.type === 'DEFAULT' ? (
                                <>
                                  &ldquo;I have paused automated replies. Our customer support team
                                  has been notified and will take over this chat shortly.&rdquo;
                                </>
                              ) : (
                                <>
                                  &ldquo;I have paused automated replies.{' '}
                                  <strong className="text-on-surface">
                                    {selectedCandidate.name} ({selectedCandidate.role})
                                  </strong>{' '}
                                  from our customer care team has been notified and assigned to your
                                  chat. They will reply to you here shortly.&rdquo;
                                </>
                              )}
                            </p>
                          </div>
                        </div>

                        <Field
                          label="Welcome Message / Greeting"
                          hint="Delivered when a customer initiates an unsolicited WhatsApp conversation."
                        >
                          <Textarea
                            value={config.welcomeMessage}
                            onChange={(e) =>
                              setConfig({ ...config, welcomeMessage: e.target.value })
                            }
                            rows={3}
                          />
                        </Field>
                      </SectionCardBody>
                    </SectionCard>

                    <SectionCard>
                      <SectionCardHeader
                        icon={<Calendar />}
                        title="Service Bookings via WhatsApp"
                        actions={
                          <Badge tone="success" size="sm">
                            Rule-Based Engine
                          </Badge>
                        }
                      />
                      <SectionCardBody className="space-y-4">
                        <div className="flex items-start justify-between gap-4 rounded-lg border border-border bg-surface-container-low p-3.5">
                          <div className="min-w-0">
                            <span className="block text-sm font-medium text-on-surface">
                              Allow Service Booking & Queue Joining
                            </span>
                            <span className="mt-0.5 block text-xs text-on-surface-variant">
                              Customers can choose location, select service, pick dates/times, and
                              enter their name directly in WhatsApp.
                            </span>
                          </div>
                          <Switch
                            checked={config.booking.enabled}
                            aria-label="Allow Service Booking & Queue Joining"
                            onCheckedChange={(enabled) =>
                              setConfig({
                                ...config,
                                booking: { ...config.booking, enabled },
                                quickReplies: { ...config.quickReplies, booking: enabled },
                              })
                            }
                          />
                        </div>

                        {config.booking.enabled && (
                          <div className="space-y-4">
                            <Field label="Permitted Booking Flow Mode">
                              <select
                                value={config.booking.mode}
                                onChange={(e) =>
                                  setConfig({
                                    ...config,
                                    booking: {
                                      ...config.booking,
                                      mode: e.target.value as ChatbotConfig['booking']['mode'],
                                    },
                                  })
                                }
                                className={cn(fieldBase, 'h-9 cursor-pointer')}
                              >
                                <option value="BOTH">
                                  Both Walk-in Tickets & Scheduled Appointments
                                </option>
                                <option value="WALKIN_ONLY">
                                  Walk-in Only (Immediate Queue Join)
                                </option>
                                <option value="APPOINTMENT_ONLY">
                                  Scheduled Appointments Only
                                </option>
                              </select>
                            </Field>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-surface-container-low px-3.5 py-2.5 text-xs font-medium text-on-surface">
                                <input
                                  type="checkbox"
                                  checked={config.booking.requireName}
                                  onChange={(e) =>
                                    setConfig({
                                      ...config,
                                      booking: {
                                        ...config.booking,
                                        requireName: e.target.checked,
                                      },
                                    })
                                  }
                                  className="size-4 rounded border-input accent-primary"
                                />
                                <span>Verify Customer Full Name</span>
                              </label>

                              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-surface-container-low px-3.5 py-2.5 text-xs font-medium text-on-surface">
                                <input
                                  type="checkbox"
                                  checked={config.booking.offerMenuAddons}
                                  onChange={(e) =>
                                    setConfig({
                                      ...config,
                                      booking: {
                                        ...config.booking,
                                        offerMenuAddons: e.target.checked,
                                      },
                                    })
                                  }
                                  className="size-4 rounded border-input accent-primary"
                                />
                                <span>Offer Catering / Add-ons Menu</span>
                              </label>
                            </div>
                          </div>
                        )}
                      </SectionCardBody>
                    </SectionCard>

                    <SectionCard>
                      <SectionCardHeader
                        icon={<CreditCard />}
                        title="WhatsApp Payments"
                        actions={
                          <Badge dot tone={onlinePayActive ? 'success' : 'neutral'} size="sm">
                            {onlinePayActive ? 'Online Pay Active' : 'Not Connected'}
                          </Badge>
                        }
                      />
                      <SectionCardBody className="space-y-4">
                        <div className="flex items-start justify-between gap-4 rounded-lg border border-border bg-surface-container-low p-3.5">
                          <div className="min-w-0">
                            <span className="block text-sm font-medium text-on-surface">
                              Accept Payments via WhatsApp
                            </span>
                            <span className="mt-0.5 block text-xs text-on-surface-variant">
                              Delivers dynamic Stripe Checkout links into WhatsApp conversations for
                              paid services and add-ons.
                            </span>
                          </div>
                          <Switch
                            checked={config.payments.enabled}
                            aria-label="Accept Payments via WhatsApp"
                            onCheckedChange={(enabled) =>
                              setConfig({
                                ...config,
                                payments: { ...config.payments, enabled },
                              })
                            }
                          />
                        </div>

                        {config.payments.enabled && (
                          <div className="space-y-4">
                            <Field label="Collection Mode for Bookings">
                              <select
                                value={config.payments.mode}
                                onChange={(e) =>
                                  setConfig({
                                    ...config,
                                    payments: {
                                      ...config.payments,
                                      mode: e.target.value as ChatbotConfig['payments']['mode'],
                                    },
                                  })
                                }
                                className={cn(fieldBase, 'h-9 cursor-pointer')}
                              >
                                <option value="BOTH">
                                  Customer Choice (Online Link or Pay at Counter)
                                </option>
                                <option value="STRIPE_ONLY">
                                  Strict Online Payment Only (link required)
                                </option>
                                <option value="COUNTER_ONLY">
                                  Pay at Counter Only (Cash / Physical POS on arrival)
                                </option>
                              </select>
                            </Field>

                            {!onlinePayActive && (
                              <Notice
                                tone="warning"
                                icon={<AlertTriangle />}
                                title="Online payments not yet connected"
                              >
                                Customers will default to Pay-at-Counter until you connect Paystack or Stripe
                                in{' '}
                                <Link
                                  href="/dashboard/settings/payments"
                                  className="font-semibold underline"
                                >
                                  Settings → Customer Payments &amp; Tax
                                </Link>
                                .
                              </Notice>
                            )}
                          </div>
                        )}
                      </SectionCardBody>
                    </SectionCard>

                    <SectionCard>
                      <SectionCardHeader icon={<Zap />} title="Automated Quick Actions Matrix" />
                      <SectionCardBody>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {[
                            {
                              key: 'status',
                              label: 'Queue Status Check',
                              desc: 'Customer replies with "Status" to get live ETA and queue position.',
                            },
                            {
                              key: 'booking',
                              label: 'Book Service / Join Line',
                              desc: 'Customer replies with "Book" to launch multi-step reservation.',
                            },
                            {
                              key: 'checkin',
                              label: 'Appointment Check-In',
                              desc: 'Customer replies with "Checkin" to self-check-in for booked visits.',
                            },
                            {
                              key: 'pay',
                              label: 'Pay Outstanding Balance',
                              desc: 'Customer replies with "Pay" to receive a direct Stripe link.',
                            },
                            {
                              key: 'cancel',
                              label: 'Cancel Ticket / Booking',
                              desc: 'Customer replies with "Cancel" to automatically leave queue.',
                            },
                            {
                              key: 'human',
                              label: 'Live Staff Handover',
                              desc: 'Customer replies with "Human" to pause bot and route to Staff Inbox.',
                            },
                          ].map((item) => (
                            <label
                              key={item.key}
                              className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-surface-container-low p-3 transition-colors hover:border-outline-variant"
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(
                                  config.quickReplies[
                                    item.key as keyof typeof config.quickReplies
                                  ],
                                )}
                                onChange={(e) => {
                                  const val = e.target.checked;
                                  setConfig((prev) => ({
                                    ...prev,
                                    quickReplies: { ...prev.quickReplies, [item.key]: val },
                                    ...(item.key === 'booking'
                                      ? { booking: { ...prev.booking, enabled: val } }
                                      : {}),
                                  }));
                                }}
                                className="mt-0.5 size-4 shrink-0 rounded border-input accent-primary"
                              />
                              <div>
                                <span className="block text-xs font-semibold text-on-surface">
                                  {item.label}
                                </span>
                                <span className="mt-0.5 block text-xs leading-snug text-on-surface-variant">
                                  {item.desc}
                                </span>
                              </div>
                            </label>
                          ))}
                        </div>
                      </SectionCardBody>
                    </SectionCard>

                    <SectionCard>
                      <SectionCardHeader icon={<Clock />} title="Auto-Recovery & Safeguard Timers" />
                      <SectionCardBody>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <Field
                            label="Inactivity Draft Reset (mins)"
                            hint="Default: 30m. Clears abandoned flows so customers restart cleanly."
                          >
                            <Input
                              type="number"
                              min={5}
                              max={120}
                              value={config.sessionTimeoutMinutes}
                              onChange={(e) =>
                                setConfig({
                                  ...config,
                                  sessionTimeoutMinutes: Number(e.target.value) || 30,
                                })
                              }
                              className="w-28 text-center font-medium tabular-nums"
                            />
                          </Field>

                          <Field
                            label="Human Mute Auto-Resume (hrs)"
                            hint="Default: 12h. Auto-resumes bot if staff leave a chat muted."
                          >
                            <Input
                              type="number"
                              min={1}
                              max={72}
                              value={config.humanHandoverHours}
                              onChange={(e) =>
                                setConfig({
                                  ...config,
                                  humanHandoverHours: Number(e.target.value) || 12,
                                })
                              }
                              className="w-28 text-center font-medium tabular-nums"
                            />
                          </Field>
                        </div>
                      </SectionCardBody>
                    </SectionCard>
                  </div>

                  {/* Live WhatsApp Simulator */}
                  <div className="lg:col-span-5">
                    <SectionCard className="sticky top-20">
                      <SectionCardHeader
                        icon={<Smartphone />}
                        title="Live WhatsApp Simulator"
                        actions={
                          <Badge tone="success" size="sm">
                            Real-time Preview
                          </Badge>
                        }
                      />
                      <SectionCardBody>
                        <div className="relative mx-auto w-full max-w-[330px] overflow-hidden rounded-[32px] border-4 border-zinc-700 bg-zinc-800 p-2.5 shadow-lg dark:border-zinc-800 dark:bg-zinc-950">
                          <div className="mx-auto mb-2 flex h-4 w-28 items-center justify-center rounded-full bg-zinc-900">
                            <div className="mr-2 size-2.5 rounded-full bg-zinc-800" />
                            <div className="h-1 w-9 rounded-full bg-zinc-800" />
                          </div>

                          <div className="relative flex h-[520px] flex-col overflow-hidden rounded-[24px] bg-[#0b141a] text-zinc-100">
                            <div className="z-10 flex items-center justify-between border-b border-[#2a3942] bg-[#202c33] px-3.5 py-2.5">
                              <div className="flex items-center gap-2.5">
                                <div className="flex size-8 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                                  <Bot className="size-4" />
                                </div>
                                <div>
                                  <div className="max-w-[120px] truncate text-xs font-semibold tracking-tight text-white">
                                    {config.botName || 'Assistant'}
                                  </div>
                                  <div className="text-[10px] font-medium text-emerald-400">
                                    online
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-3 text-xs text-zinc-400">
                                <Video className="size-4" />
                                <Phone className="size-4" />
                                <MoreVertical className="size-4" />
                              </div>
                            </div>

                            <div className="flex-1 space-y-3 overflow-y-auto bg-[radial-gradient(#1f2c34_1px,transparent_1px)] [background-size:16px_16px] p-3">
                              <div className="flex justify-center">
                                <span className="rounded-md bg-[#182229] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-zinc-400">
                                  Today
                                </span>
                              </div>

                              <div className="flex justify-end">
                                <div className="max-w-[80%] rounded-2xl rounded-tr-none bg-[#005c4b] p-2.5 text-xs text-white shadow-xs">
                                  <p>Hi</p>
                                  <span className="float-right ml-2 mt-1 text-[9px] text-emerald-200">
                                    10:41 AM
                                  </span>
                                </div>
                              </div>

                              <div className="flex justify-start">
                                <div className="max-w-[90%] rounded-2xl rounded-tl-none border border-[#2a3942]/40 bg-[#202c33] p-3 text-xs text-zinc-200 shadow-md">
                                  <div className="mb-1 text-[13px] font-bold text-emerald-400">
                                    *{config.botName || 'Assistant'}*
                                  </div>
                                  <div className="mb-2 whitespace-pre-wrap text-[11px] leading-relaxed text-zinc-300">
                                    {config.welcomeMessage}
                                  </div>

                                  <div className="space-y-1 border-t border-[#2a3942] py-1 font-mono text-[11px]">
                                    {simulatedMenu.map((line, idx) => (
                                      <div key={idx} className="font-medium text-zinc-200">
                                        {line}
                                      </div>
                                    ))}
                                  </div>

                                  <div className="mt-2 font-sans text-[10px] italic text-zinc-400">
                                    Reply with a number to proceed.
                                  </div>

                                  <span className="float-right mt-1 flex items-center gap-0.5 text-[9px] text-zinc-400">
                                    10:42 AM <span className="text-[11px] text-sky-400">✓✓</span>
                                  </span>
                                </div>
                              </div>

                              {config.payments.enabled && onlinePayActive && (
                                <div className="flex justify-start">
                                  <div className="max-w-[90%] rounded-2xl rounded-tl-none border border-indigo-500/30 bg-[#202c33] p-3 text-xs text-zinc-200 shadow-md">
                                    <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold text-indigo-400">
                                      <CreditCard className="size-3.5" /> *Secure Payment Link*
                                    </div>
                                    <p className="text-[11px] text-zinc-300">
                                      💳 Total: <strong>113.00</strong>
                                    </p>
                                    <div className="mt-2 break-all rounded-lg bg-[#111b21] p-1.5 font-mono text-[10px] text-sky-400">
                                      👉 qmova.yqbuddy.com/pay/demo
                                    </div>
                                    <span className="float-right mt-1 text-[9px] text-zinc-400">
                                      10:43 AM
                                    </span>
                                  </div>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-2 border-t border-[#2a3942] bg-[#202c33] p-2">
                              <Smile className="size-5 text-zinc-400" />
                              <div className="flex h-8 flex-1 items-center rounded-full bg-[#2a3942] px-3 text-[11px] text-zinc-400">
                                Type a message...
                              </div>
                              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                                <Mic className="size-4" />
                              </div>
                            </div>
                          </div>
                        </div>
                      </SectionCardBody>
                    </SectionCard>
                  </div>
                </div>
              </div>
            )}
          </FeatureGuard>
        </SectionCardBody>

        {!isLoading && (
          <SectionCardFooter hint="Changes affect live WhatsApp greetings, quick replies, and handover routing immediately upon save.">
            <Button
              onClick={handleSave}
              disabled={updateMutation.isPending}
              loading={updateMutation.isPending}
            >
              {updateMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              Save All Chatbot Settings
            </Button>
          </SectionCardFooter>
        )}
      </SectionCard>
    </div>
  );
}
