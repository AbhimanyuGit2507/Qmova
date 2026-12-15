import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bell, ChevronDown, ChevronUp, MessageSquare } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import {
  CUSTOMER_MESSAGES,
  eventChannels,
  isMessageOn,
  setMessage,
  type CustomerMessage,
  type EventOverrides,
} from '@/lib/customer-messages';
import { Badge, Button, SectionCard, SectionCardBody, SectionCardHeader, Spinner, Switch } from '../../ui';
import CommunicationMatrixTab from './CommunicationMatrixTab';

const CHANNEL_NAMES = { webPush: 'Browser alert', email: 'Email', whatsapp: 'WhatsApp' } as const;

function channelSummary(overrides: EventOverrides | undefined, msg: CustomerMessage): string {
  const used = new Set<string>();
  for (const op of msg.ops) {
    const ch = eventChannels(overrides, op);
    for (const key of Object.keys(CHANNEL_NAMES) as (keyof typeof CHANNEL_NAMES)[]) {
      if (ch[key]) used.add(CHANNEL_NAMES[key]);
    }
  }
  return used.size ? `By ${[...used].join(', ')}` : 'Off';
}

/** The simple list: one switch per message customers get, plus the cost saver. */
export default function CustomerMessages() {
  const queryClient = useQueryClient();
  const [showAdvanced, setShowAdvanced] = useState(false);
  const { data: matrix, isLoading } = useQuery<AnyFixMe>({
    queryKey: ['communication', 'matrix'],
    queryFn: () => fetchApi('/communication/matrix'),
  });

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      fetchApi('/communication/matrix', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['communication', 'matrix'] });
      toast.success('Saved');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Could not save'),
  });

  if (isLoading || !matrix) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }

  const overrides: EventOverrides = matrix.eventOverrides ?? {};
  const costSaver = matrix.waterfallRules?.skipWhatsAppIfTabActive !== false;

  return (
    <div className="space-y-6">
      <SectionCard>
        <SectionCardHeader
          icon={<MessageSquare />}
          title="Customer messages"
          description="Choose which messages customers get. Branches can switch a channel off, never back on."
        />
        <SectionCardBody className="p-0">
          <ul className="divide-y divide-border">
            {CUSTOMER_MESSAGES.map((msg) => {
              const on = isMessageOn(overrides, msg);
              return (
                <li key={msg.id} className="flex min-h-14 items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-on-surface">{msg.label}</p>
                    <p className="text-xs text-on-surface-variant">
                      {msg.description} {on && <span>· {channelSummary(overrides, msg)}</span>}
                    </p>
                    {msg.note && <p className="text-xs text-outline">{msg.note}</p>}
                  </div>
                  <Switch
                    checked={on}
                    disabled={save.isPending}
                    onCheckedChange={(next) => save.mutate({ eventOverrides: setMessage(overrides, msg, next) })}
                    aria-label={msg.label}
                  />
                </li>
              );
            })}
            <li className="flex min-h-14 items-center gap-3 bg-surface-container-low/50 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-on-surface">Smart cost saver</p>
                <p className="text-xs text-on-surface-variant">
                  Skip the paid WhatsApp message when the customer already has their live ticket open.
                </p>
              </div>
              <Switch
                checked={costSaver}
                disabled={save.isPending}
                onCheckedChange={(next) =>
                  save.mutate({ waterfallRules: { ...matrix.waterfallRules, skipWhatsAppIfTabActive: next } })
                }
                aria-label="Smart cost saver"
              />
            </li>
          </ul>
        </SectionCardBody>
      </SectionCard>

      <SectionCard>
        <SectionCardHeader
          icon={<Bell />}
          title={
            <span className="inline-flex items-center gap-2">
              Browser alerts
              <Badge dot tone="success" size="sm">
                Ready
              </Badge>
            </span>
          }
          description="Free alerts on the customer's lock screen once they allow them on their live ticket. Works on Android, Chrome, Edge and iPhone home-screen apps."
        />
        <SectionCardBody>
          <p className="text-sm text-on-surface-variant">
            Nothing to set up. While the live ticket is open, its screen stays awake and plays a chime when it is the
            customer&apos;s turn. If the ticket is closed on an iPhone, WhatsApp takes over.
          </p>
        </SectionCardBody>
      </SectionCard>

      <div>
        <Button type="button" variant="ghost" size="sm" onClick={() => setShowAdvanced((v) => !v)}>
          {showAdvanced ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          Advanced channel matrix
        </Button>
        {showAdvanced && (
          <div className="mt-3">
            <CommunicationMatrixTab />
          </div>
        )}
      </div>
    </div>
  );
}
