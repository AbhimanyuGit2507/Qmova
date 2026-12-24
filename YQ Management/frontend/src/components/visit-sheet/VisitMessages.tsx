import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bell, Mail, MessageSquare, RefreshCw, Send, Smartphone } from 'lucide-react';
import { customerMessage } from '@yq/shared';
import { fetchApi } from '@/lib/api';
import type { StatusTone } from '@/lib/visit-status';
import { Badge, Button } from '@/components/ui';
import { formatDateTime } from './helpers';

interface MessageLog {
  id: string;
  eventType: string;
  channel: string;
  status: string;
  errorCode?: string | null;
  createdAt: string;
}

type Channel = 'ALL' | 'EMAIL' | 'WHATSAPP';

const CHANNEL: Record<string, { label: string; icon: typeof Bell }> = {
  WEB_PUSH: { label: 'Phone alert', icon: Bell },
  EMAIL: { label: 'Email', icon: Mail },
  WHATSAPP_META: { label: 'WhatsApp', icon: MessageSquare },
  WHATSAPP_EVO: { label: 'WhatsApp', icon: MessageSquare },
  SMS: { label: 'SMS', icon: Smartphone },
};

const outcome = (log: MessageLog): { text: string; tone: StatusTone; why?: string } => {
  if (log.status === 'DELIVERED') return { text: 'Delivered', tone: 'success' };
  if (log.status === 'READ') return { text: 'Read', tone: 'success' };
  if (log.status === 'SENT') return { text: 'Sent', tone: 'success' };
  if (log.status === 'SKIPPED')
    return {
      text: 'Not needed',
      tone: 'neutral',
      why: log.errorCode === 'ACTIVE_ON_TAB_PRESENCE' ? 'The customer had their ticket open.' : undefined,
    };
  // Older rows hold a code instead of a sentence.
  return { text: 'Not sent', tone: 'danger', why: /\s/.test(log.errorCode ?? '') ? log.errorCode! : undefined };
};

/** What this customer was told, and a way to tell them again. */
export function VisitMessages({
  visitId,
  customerEmail,
  customerPhone,
  timezone,
}: {
  visitId: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  timezone?: string;
}) {
  const [sending, setSending] = useState<Channel | null>(null);
  const { data, isFetching, refetch } = useQuery({
    queryKey: ['visit-notifications', visitId],
    queryFn: () => fetchApi<AnyFixMe>(`/visits/${visitId}`),
    enabled: Boolean(visitId),
    staleTime: 15_000,
  });
  const logs: MessageLog[] = Array.isArray(data?.notificationLogs) ? data.notificationLogs : [];
  const email = data?.customer?.email || customerEmail;
  const phone = data?.customer?.phone || customerPhone;

  const sendAgain = async (channel: Channel) => {
    setSending(channel);
    try {
      const res = await fetchApi<AnyFixMe>(`/visits/${visitId}/resend-notification`, {
        method: 'POST',
        body: JSON.stringify({ channel }),
      });
      const { whatsappSent, email: emailed, webPush } = res?.channels ?? {};
      const by = [whatsappSent && 'WhatsApp', emailed && 'email', webPush && 'phone alert'].filter(Boolean);
      if (by.length) toast.success(`Sent by ${by.join(' and ')}`);
      else toast.error('Not sent. See why in the list.');
    } catch (err) {
      toast.error((err as Error).message || 'Could not send the message. Try again.');
    } finally {
      setSending(null);
      void refetch();
    }
  };

  return (
    <section className="space-y-2.5 rounded-xl border border-border bg-surface-container-low p-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-on-surface">Messages to this customer</h4>
        <Button variant="ghost" size="icon-sm" onClick={() => refetch()} aria-label="Refresh">
          <RefreshCw className={isFetching ? 'size-3.5 animate-spin' : 'size-3.5'} />
        </Button>
      </div>

      {phone || email ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" loading={sending === 'ALL'} disabled={Boolean(sending)} onClick={() => sendAgain('ALL')}>
            <Send className="size-3.5" />
            Send again
          </Button>
          {phone && email && (
            <>
              <Button
                size="sm"
                variant="outline"
                loading={sending === 'WHATSAPP'}
                disabled={Boolean(sending)}
                onClick={() => sendAgain('WHATSAPP')}
              >
                <MessageSquare className="size-3.5" />
                Only WhatsApp
              </Button>
              <Button
                size="sm"
                variant="outline"
                loading={sending === 'EMAIL'}
                disabled={Boolean(sending)}
                onClick={() => sendAgain('EMAIL')}
              >
                <Mail className="size-3.5" />
                Only email
              </Button>
            </>
          )}
        </div>
      ) : (
        <p className="text-xs text-on-surface-variant">Add a phone number or email address to send messages.</p>
      )}

      {logs.length > 0 ? (
        <ul className="space-y-1.5 border-t border-border pt-2.5">
          {logs.slice(0, 5).map((log) => {
            const channel = CHANNEL[log.channel] ?? { label: log.channel, icon: Smartphone };
            const { text, tone, why } = outcome(log);
            return (
              <li key={log.id} className="flex items-start justify-between gap-2 text-xs">
                <div className="flex min-w-0 items-start gap-1.5">
                  <channel.icon className="mt-0.5 size-3.5 shrink-0 text-on-surface-variant" aria-label={channel.label} />
                  <p className="min-w-0 text-on-surface">
                    {customerMessage(log.eventType)?.label ?? 'Message'}
                    <span className="text-on-surface-variant">, {formatDateTime(log.createdAt, timezone)}</span>
                    {why && <span className="block text-on-surface-variant">{why}</span>}
                  </p>
                </div>
                <Badge tone={tone} size="sm">
                  {text}
                </Badge>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-xs text-on-surface-variant">No messages sent yet.</p>
      )}
    </section>
  );
}
