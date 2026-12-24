import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bot, Loader2, Save } from 'lucide-react';
import {
  chatGreeting,
  chatMenu,
  DEFAULT_CHAT_WELCOME,
  TEAM_ROLE_LABELS,
  type ChatAction,
  type ChatbotConfig,
} from '@yq/shared';
import { fetchApi } from '../../lib/api';
import { cn } from '@/lib/utils';
import { FeatureGuard } from '../guards/FeatureGuard';
import {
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

const ACTIONS: { action: ChatAction; title: string; detail: string }[] = [
  {
    action: 'status',
    title: 'Look up their ticket or booking',
    detail: 'Place in line, waiting time, the stage they are at and the link to their ticket.',
  },
  {
    action: 'booking',
    title: 'Join the line or book a time',
    detail: 'Uses your services, opening hours and free times.',
  },
  {
    action: 'checkin',
    title: 'Say "I\'m here" for a booking',
    detail: 'Checks them in on the day, so your team sees that they have arrived.',
  },
  {
    action: 'pay',
    title: 'Ask what they still have to pay',
    detail: 'Shows the amount and where to pay it.',
  },
  {
    action: 'cancel',
    title: 'Cancel a ticket or booking',
    detail: 'The assistant asks "are you sure" first. Paid bookings go to your team.',
  },
  {
    action: 'human',
    title: 'Ask for a person',
    detail: 'Your team gets an alert and the assistant goes quiet for that customer.',
  },
];

const ANYONE = 'anyone';
const selectClass = cn(fieldBase, 'h-11 cursor-pointer');

interface Agent {
  id: string;
  name: string;
  role: string;
  type: 'USER' | 'STAFF';
}

function Setting({
  title,
  detail,
  checked,
  onChange,
  children,
}: {
  title: string;
  detail: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-4 py-4 first:pt-0 last:pb-0">
      <label className="flex min-h-11 cursor-pointer items-start justify-between gap-4">
        <span>
          <span className="block text-sm font-medium text-on-surface">{title}</span>
          <span className="block text-[0.8125rem] text-on-surface-variant">{detail}</span>
        </span>
        <Switch checked={checked} onCheckedChange={onChange} aria-label={title} className="mt-0.5" />
      </label>
      {checked && children}
    </div>
  );
}

export default function ChatbotSettings() {
  const queryClient = useQueryClient();
  const { data: tenant, isLoading } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
  });
  const { data: staff = [] } = useQuery({ queryKey: ['staff'], queryFn: () => fetchApi('/staff') });
  const { data: users = [] } = useQuery({ queryKey: ['users'], queryFn: () => fetchApi('/users') });

  const [draft, setDraft] = useState<ChatbotConfig | null>(null);
  const config: ChatbotConfig = draft ?? tenant?.chatbotConfig ?? {};
  const change = (part: Partial<ChatbotConfig>) => setDraft({ ...config, ...part });

  const agents: Agent[] = [
    ...users.map((u: AnyFixMe) => ({
      id: u.id,
      name: u.name || u.email,
      role: TEAM_ROLE_LABELS[u.role] ?? 'Team',
      type: 'USER' as const,
    })),
    ...staff
      .filter((s: AnyFixMe) => !s.email || !users.some((u: AnyFixMe) => u.email === s.email))
      .map((s: AnyFixMe) => ({
        id: s.id,
        name: s.name,
        role: s.title || 'Staff',
        type: 'STAFF' as const,
      })),
  ];

  const save = useMutation({
    mutationFn: (data: { chatbotEnabled?: boolean; chatbotConfig?: ChatbotConfig }) =>
      fetchApi(`/tenant/${tenant?.id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    onSuccess: async (_, sent) => {
      await queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      if (sent.chatbotConfig) setDraft(null);
      toast.success(
        sent.chatbotConfig
          ? 'Saved. Customers see it from their next message.'
          : sent.chatbotEnabled
            ? 'The assistant is on'
            : 'The assistant is off',
      );
    },
    onError: (e: Error) => toast.error(e.message || 'Not saved. Please try again.'),
  });

  const on = Boolean(tenant?.chatbotEnabled);
  const connected = Boolean(tenant?.whatsappConnected || tenant?.metaCloudPhoneNumberId);
  const booking = config.booking ?? {};
  const isOn = (a: ChatAction) =>
    config.quickReplies?.[a] !== false && (a !== 'booking' || booking.enabled !== false);
  const setAction = (a: ChatAction, value: boolean) =>
    change({
      quickReplies: { ...config.quickReplies, [a]: value },
      ...(a === 'booking' ? { booking: { ...booking, enabled: value } } : {}),
    });

  return (
    <SectionCard id="chatbot-settings">
      <SectionCardHeader
        icon={<Bot />}
        title="WhatsApp assistant"
        description="Answers customers who write to your WhatsApp number, day and night. Your team can read every chat in the inbox and step in."
      />
      <SectionCardBody>
        <FeatureGuard
          featureKey="whatsappChatbot"
          featureName="WhatsApp assistant"
          description="Lets customers check their place in line, book, check in and cancel by sending you a WhatsApp message."
        >
          {isLoading ? (
            <div className="flex justify-center py-12 text-on-surface-variant">
              <Loader2 className="size-6 animate-spin" aria-label="Loading" />
            </div>
          ) : (
            <div className="space-y-8">
              <Setting
                title="Answer customers automatically"
                detail={
                  on
                    ? 'On. Turn it off and messages only arrive in your inbox.'
                    : 'Off. Messages arrive in your inbox and wait for your team.'
                }
                checked={on}
                onChange={(chatbotEnabled) => save.mutate({ chatbotEnabled })}
              />
              {on && !connected && (
                <Notice tone="warning" title="WhatsApp is not connected yet">
                  Connect it in step 1. Until then no messages come in.
                </Notice>
              )}

              {on && (
                <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                  <div className="space-y-8 lg:col-span-7">
                    <section className="space-y-4">
                      <h3 className="text-base font-semibold text-on-surface">What it says first</h3>
                      <Field label="Name of the assistant">
                        <Input
                          value={config.botName ?? ''}
                          maxLength={40}
                          placeholder={tenant?.name}
                          onChange={(e) => change({ botName: e.target.value })}
                        />
                      </Field>
                      <Field label="Welcome message">
                        <Textarea
                          rows={2}
                          maxLength={300}
                          value={config.welcomeMessage ?? ''}
                          placeholder={DEFAULT_CHAT_WELCOME}
                          onChange={(e) => change({ welcomeMessage: e.target.value })}
                        />
                      </Field>
                    </section>

                    <section>
                      <h3 className="mb-4 text-base font-semibold text-on-surface">
                        What customers can do
                      </h3>
                      <div className="divide-y divide-border">
                        {ACTIONS.map(({ action, title, detail }) => (
                          <Setting
                            key={action}
                            title={title}
                            detail={detail}
                            checked={isOn(action)}
                            onChange={(value) => setAction(action, value)}
                          >
                            {action === 'booking' && (
                              <div className="space-y-4 rounded-xl border border-border p-4">
                                <Field label="They can">
                                  <select
                                    className={selectClass}
                                    value={booking.mode ?? 'BOTH'}
                                    onChange={(e) =>
                                      change({
                                        booking: { ...booking, mode: e.target.value as 'BOTH' },
                                      })
                                    }
                                  >
                                    <option value="BOTH">Join the line or book a time</option>
                                    <option value="WALKIN_ONLY">Only join the line</option>
                                    <option value="APPOINTMENT_ONLY">Only book a time</option>
                                  </select>
                                </Field>
                                <Field
                                  label="Paying for a booking"
                                  hint="Only for services you can pay online. A service that must be paid online always asks for it."
                                >
                                  <select
                                    className={selectClass}
                                    value={
                                      config.payments?.enabled === false
                                        ? 'COUNTER_ONLY'
                                        : (config.payments?.mode ?? 'BOTH')
                                    }
                                    onChange={(e) =>
                                      change({
                                        payments: { enabled: true, mode: e.target.value as 'BOTH' },
                                      })
                                    }
                                  >
                                    <option value="BOTH">Online or at the front desk</option>
                                    <option value="STRIPE_ONLY">Online only</option>
                                    <option value="COUNTER_ONLY">At the front desk only</option>
                                  </select>
                                </Field>
                                <Setting
                                  title="Offer extras"
                                  detail="Shows the menu of the service, if it has one."
                                  checked={booking.offerMenuAddons !== false}
                                  onChange={(offerMenuAddons) =>
                                    change({ booking: { ...booking, offerMenuAddons } })
                                  }
                                />
                                <Setting
                                  title="Ask who is coming every time"
                                  detail="Best when families share a phone. Off: a returning customer is not asked again."
                                  checked={booking.requireName !== false}
                                  onChange={(requireName) =>
                                    change({ booking: { ...booking, requireName } })
                                  }
                                />
                              </div>
                            )}
                            {action === 'human' && (
                              <div className="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-2">
                                <Field label="Who answers">
                                  <select
                                    className={selectClass}
                                    value={config.fallbackAgentId ?? ANYONE}
                                    onChange={(e) => {
                                      const agent = agents.find((a) => a.id === e.target.value);
                                      change({
                                        agentName: agent?.name ?? 'Support Team',
                                        fallbackAgentId: agent?.id,
                                        fallbackAgentType: agent?.type ?? 'DEFAULT',
                                        fallbackAgentRole: agent?.role,
                                      });
                                    }}
                                  >
                                    <option value={ANYONE}>Anyone on the team</option>
                                    {agents.map((a) => (
                                      <option key={a.id} value={a.id}>
                                        {a.name} ({a.role})
                                      </option>
                                    ))}
                                  </select>
                                </Field>
                                <Field label="Assistant starts again after">
                                  <select
                                    className={selectClass}
                                    value={String(config.humanHandoverHours ?? 12)}
                                    onChange={(e) =>
                                      change({ humanHandoverHours: Number(e.target.value) })
                                    }
                                  >
                                    {[...new Set([2, 6, 12, 24, 48, config.humanHandoverHours ?? 12])]
                                      .sort((a, b) => a - b)
                                      .map((h) => (
                                        <option key={h} value={String(h)}>
                                          {h} hours
                                        </option>
                                      ))}
                                  </select>
                                </Field>
                              </div>
                            )}
                          </Setting>
                        ))}
                      </div>
                    </section>

                    {tenant?.aiAvailable && (
                      <section>
                        <h3 className="mb-4 text-base font-semibold text-on-surface">
                          How it understands people
                        </h3>
                        <Setting
                          title="Understand whole sentences"
                          detail='Customers can write "can I come tomorrow at 2?" instead of picking numbers. Their messages are then read by an outside AI service, so check that this fits your privacy rules.'
                          checked={config.useAi === true}
                          onChange={(useAi) => change({ useAi })}
                        />
                      </section>
                    )}
                  </div>

                  <div className="lg:col-span-5">
                    <div className="space-y-3 lg:sticky lg:top-24">
                      <h3 className="text-base font-semibold text-on-surface">What customers get</h3>
                      <div className="space-y-3 rounded-2xl border border-border bg-surface-container-low p-4 text-sm">
                        <p className="ml-auto w-fit rounded-2xl rounded-tr-sm bg-success-soft px-3 py-2 text-on-surface">
                          Hi
                        </p>
                        <p
                          data-testid="chat-preview"
                          className="max-w-[90%] rounded-2xl rounded-tl-sm border border-border bg-card px-3 py-2 whitespace-pre-line text-on-surface"
                        >
                          {chatGreeting(config, tenant?.name ?? '').replace(/\*/g, '')}
                        </p>
                      </div>
                      {chatMenu(config).length === 0 && (
                        <Notice tone="warning" title="Nothing is switched on">
                          Customers would get a greeting and no choices.
                        </Notice>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </FeatureGuard>
      </SectionCardBody>
      {on && (
        <SectionCardFooter>
          <Button
            onClick={() => save.mutate({ chatbotConfig: config })}
            disabled={!draft || save.isPending}
          >
            {save.isPending ? <Loader2 className="animate-spin" /> : <Save />}
            Save changes
          </Button>
        </SectionCardFooter>
      )}
    </SectionCard>
  );
}
