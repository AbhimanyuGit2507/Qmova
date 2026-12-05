import React from 'react';
import Link from 'next/link';
import { ExternalLink, Lock, MessageSquare } from 'lucide-react';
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
