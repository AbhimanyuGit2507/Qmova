import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, ExternalLink, Lock, MessageSquare, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { usePlan } from '@/hooks/usePlan';
import { Button, EmptyState, Notice } from '@/components/ui';
import { WhatsAppChatPanel } from '@/components/WhatsAppChatPanel';
import { VisitNotificationControlCard } from '@/components/VisitNotificationControlCard';
import { getVisitEmail, getVisitPhone } from './helpers';
import type { VisitTabProps } from './parts';

/** Delivery status + resend, and the WhatsApp conversation for this visit. */
export function MessagesTab({ visit, controller }: VisitTabProps) {
  const plan = usePlan();
  const phone = getVisitPhone(visit);
  const email = getVisitEmail(visit);
  const whatsappConnected = Boolean(controller.tenant?.whatsappConnected);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {!visit.isToken && (
        <VisitNotificationControlCard visitId={visit.id} customerEmail={email} customerPhone={phone} />
      )}

      {phone && <BotPill phone={phone} />}

      <div className="flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
          <MessageSquare className="size-3.5" />
          Chat {phone ? <span className="font-mono normal-case text-on-surface-variant">{phone}</span> : null}
        </h4>
        {phone && (
          <Link
            href={`/dashboard/inbox?phone=${encodeURIComponent(phone)}`}
            className="flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            Care Portal <ExternalLink className="size-3" />
          </Link>
        )}
      </div>

      <div className="min-h-72 flex-1 overflow-hidden rounded-xl border border-border">
        {!phone ? (
          <EmptyState icon={<MessageSquare />} title="No phone number" description="Add a phone number to this customer to chat on WhatsApp." />
        ) : !plan.isFeatureEnabled('whatsappChat') ? (
          <EmptyState
            icon={<Lock />}
            title="Chat locked"
            description="WhatsApp chat is not included in the current plan."
            action={
              <Link href="/dashboard/settings/billing">
                <Button size="sm" variant="outline">
                  Upgrade plan
                </Button>
              </Link>
            }
          />
        ) : !whatsappConnected ? (
          <div className="p-3">
            <Notice
              tone="warning"
              title="WhatsApp disconnected"
              action={
                <Link href="/dashboard/settings/integrations">
                  <Button size="sm">Connect</Button>
                </Link>
              }
            >
              Connect WhatsApp to chat with customers directly.
            </Notice>
          </div>
        ) : (
          <WhatsAppChatPanel
            tokenId={visit.id}
            customerName={visit.customer?.name}
            customerPhone={phone || undefined}
            queueName={visit.service?.name}
            hideHeader={true}
          />
        )}
      </div>
    </div>
  );
}

const digits = (p: string) => p.replace(/\D/g, '');

/** Shows whether the WhatsApp AI assistant answers this customer, and lets staff mute or resume it. */
export function BotPill({ phone }: { phone: string }) {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['inbox-conversations', 'drawer'],
    queryFn: () => fetchApi<AnyFixMe[]>('/messages/inbox'),
    staleTime: 15_000,
  });
  const conv = (Array.isArray(data) ? data : []).find((c) => digits(c.customerPhone || '') === digits(phone));
  const paused = Boolean(conv?.isHumanPaused);
  const toggle = useMutation({
    mutationFn: () =>
      fetchApi<AnyFixMe>(`/messages/inbox/${encodeURIComponent(conv.customerPhone)}/toggle-bot`, {
        method: 'POST',
        body: JSON.stringify({ paused: !paused }),
      }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['inbox-conversations'] });
      toast.success(res?.isHumanPaused ? 'AI assistant muted. Staff reply here.' : 'AI assistant resumed');
    },
    onError: () => toast.error('Failed to change AI assistant'),
  });
  if (!conv) return null;
  return (
    <button
      type="button"
      onClick={() => toggle.mutate()}
      disabled={toggle.isPending}
      aria-pressed={paused}
      className="inline-flex min-h-9 w-fit cursor-pointer items-center gap-1.5 rounded-full border border-border px-3 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container disabled:opacity-60"
      title={paused ? 'Let the AI assistant answer again' : 'Mute the AI assistant so staff can reply'}
    >
      {paused ? <UserRound className="size-3.5 text-warning" /> : <Bot className="size-3.5 text-success" />}
      {paused ? 'AI muted · Resume' : 'AI answering · Mute'}
    </button>
  );
}
