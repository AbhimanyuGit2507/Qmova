import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Bell,
  CheckCircle2,
  Loader2,
  Mail,
  MessageSquare,
  RefreshCw,
  Send,
  Smartphone,
  XCircle,
  Zap,
} from 'lucide-react';
import { fetchApi } from '../lib/api';

interface NotificationLogItem {
  id: string;
  eventType: string;
  channel: string;
  status: string;
  errorCode?: string | null;
  estimatedCostUsd?: number | string;
  createdAt: string;
}

interface VisitNotificationControlCardProps {
  visitId: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  initialLogs?: NotificationLogItem[];
}

export function VisitNotificationControlCard({
  visitId,
  customerEmail,
  customerPhone,
  initialLogs,
}: VisitNotificationControlCardProps) {
  const queryClient = useQueryClient();
  const [resendingChannel, setResendingChannel] = useState<string | null>(null);

  const {
    data: visitDetail,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['visit-notifications', visitId],
    queryFn: () => fetchApi(`/visits/${visitId}`),
    enabled: Boolean(visitId),
    staleTime: 15_000,
  });

  const logs: NotificationLogItem[] = Array.isArray(visitDetail?.notificationLogs)
    ? visitDetail.notificationLogs
    : Array.isArray(initialLogs)
    ? initialLogs
    : [];

  const email = visitDetail?.customer?.email || customerEmail;
  const phone = visitDetail?.customer?.phone || customerPhone;

  const handleResend = async (channel: 'ALL' | 'EMAIL' | 'WHATSAPP' | 'PUSH') => {
    setResendingChannel(channel);
    try {
      const res: any = await fetchApi(`/visits/${visitId}/resend-notification`, {
        method: 'POST',
        body: JSON.stringify({ channel }),
      });

      const ch = res?.channels || {};
      const parts: string[] = [];
      if (ch.webPush) parts.push('Web Push ✓');
      if (ch.email) parts.push('Email ✓');
      if (ch.whatsappSent) parts.push('WhatsApp ✓');
      if (ch.smsSent) parts.push('SMS ✓');

      if (parts.length > 0) {
        toast.success(`Dispatched: ${parts.join(' · ')}`);
      } else if (channel === 'EMAIL' && !email) {
        toast.error('Customer has no email address on file');
      } else if (channel === 'WHATSAPP' && !phone) {
        toast.error('Customer has no phone number on file');
      } else if (ch.activeOnTab && channel === 'ALL') {
        toast.info('Customer is viewing live tracker — Web Push/Email handled');
      } else {
        toast.info('Dispatch completed — check delivery log below for details');
      }

      await refetch();
      queryClient.invalidateQueries({ queryKey: ['visit-notifications', visitId] });
    } catch (err: any) {
      toast.error(err?.message || 'Failed to resend notification');
    } finally {
      setResendingChannel(null);
    }
  };

  const formatChannel = (ch: string) => {
    switch (ch) {
      case 'WEB_PUSH':
        return { label: 'Push', Icon: Bell, color: 'text-purple-600 dark:text-purple-400' };
      case 'EMAIL':
        return { label: 'Email', Icon: Mail, color: 'text-blue-600 dark:text-blue-400' };
      case 'WHATSAPP_META':
      case 'WHATSAPP_EVO':
        return { label: 'WhatsApp', Icon: MessageSquare, color: 'text-emerald-600 dark:text-emerald-400' };
      default:
        return { label: ch, Icon: Smartphone, color: 'text-zinc-500' };
    }
  };

  const formatStatus = (log: NotificationLogItem) => {
    if (log.status === 'SENT' || log.status === 'DELIVERED') {
      return {
        text: log.status,
        cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
        Icon: CheckCircle2,
      };
    }
    if (log.status === 'SKIPPED') {
      const text = log.errorCode === 'ACTIVE_ON_TAB_PRESENCE' ? 'Saved (On Tab)' : 'Skipped';
      return {
        text,
        cls: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20',
        Icon: Zap,
      };
    }
    return {
      text: log.errorCode || 'FAILED',
      cls: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20',
      Icon: XCircle,
    };
  };

  return (
    <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Bell className="w-3.5 h-3.5 text-indigo-500" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
            Customer Notifications
          </span>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded transition-colors"
          title="Refresh delivery logs"
        >
          <RefreshCw className={`w-3 h-3 ${isFetching ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Resend Buttons */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => handleResend('ALL')}
          disabled={Boolean(resendingChannel)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition-colors disabled:opacity-50"
        >
          {resendingChannel === 'ALL' ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <Send className="w-3 h-3" />
          )}
          Resend Ticket
        </button>

        {email && (
          <button
            type="button"
            onClick={() => handleResend('EMAIL')}
            disabled={Boolean(resendingChannel)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:border-blue-500 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 transition-colors disabled:opacity-50"
          >
            {resendingChannel === 'EMAIL' ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Mail className="w-3 h-3 text-blue-500" />
            )}
            Email
          </button>
        )}

        {phone && (
          <button
            type="button"
            onClick={() => handleResend('WHATSAPP')}
            disabled={Boolean(resendingChannel)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:border-emerald-500 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 transition-colors disabled:opacity-50"
          >
            {resendingChannel === 'WHATSAPP' ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <MessageSquare className="w-3 h-3 text-emerald-500" />
            )}
            WhatsApp
          </button>
        )}

        <button
          type="button"
          onClick={() => handleResend('PUSH')}
          disabled={Boolean(resendingChannel)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:border-purple-500 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 transition-colors disabled:opacity-50"
        >
          {resendingChannel === 'PUSH' ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <Bell className="w-3 h-3 text-purple-500" />
          )}
          Push
        </button>
      </div>

      {/* Latest Delivery Timeline */}
      {logs.length > 0 ? (
        <div className="space-y-1 pt-1 border-t border-zinc-200/70 dark:border-zinc-800">
          {logs.slice(0, 4).map((log) => {
            const ch = formatChannel(log.channel);
            const st = formatStatus(log);
            const ChIcon = ch.Icon;
            const StIcon = st.Icon;
            return (
              <div
                key={log.id}
                className="flex items-center justify-between gap-2 text-[11px] py-0.5"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <ChIcon className={`w-3 h-3 shrink-0 ${ch.color}`} />
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                    {ch.label}
                  </span>
                  <span className="text-[10px] text-zinc-400 truncate">
                    ({log.eventType.replace(/_/g, ' ')})
                  </span>
                </div>
                <span
                  title={log.errorCode || log.status}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 max-w-[145px] truncate ${st.cls}`}
                >
                  <StIcon className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate">{st.text}</span>
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-[11px] text-zinc-400">
          No automated notifications logged for this visit yet.
        </p>
      )}
    </div>
  );
}

