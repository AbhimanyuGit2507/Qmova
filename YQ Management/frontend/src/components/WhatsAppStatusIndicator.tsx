import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchApi, ApiError } from '../lib/api';
import { cn } from '@/lib/utils';

interface WhatsAppStatusIndicatorProps {
  variant?: 'pill' | 'row';
}

export function WhatsAppStatusIndicator({ variant = 'pill' }: WhatsAppStatusIndicatorProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['whatsapp-status'],
    queryFn: () => fetchApi('/whatsapp/status'),
    refetchInterval: (query: AnyFixMe) => (query.state.error ? false : 15000),
    retry: false,
  });

  const isAuthError = error instanceof ApiError && (error.status === 401 || error.status === 404);
  const isConnected = data?.state === 'open' || data?.state === 'CONNECTED';

  let dotClass = 'bg-outline';
  let label = 'WhatsApp unconfigured';
  let shortLabel = 'Not configured';
  let title = 'WhatsApp channel not configured';

  if (isLoading) {
    dotClass = 'bg-outline animate-pulse';
    label = 'Checking WhatsApp...';
    shortLabel = 'Checking';
    title = 'Checking WhatsApp channel connection';
  } else if (isAuthError) {
    dotClass = 'bg-outline';
    label = 'WhatsApp not configured';
    shortLabel = 'Unconfigured';
  } else if (error || !isConnected) {
    dotClass = 'bg-danger';
    label = 'WhatsApp offline';
    shortLabel = 'Offline';
    title = 'WhatsApp is disconnected. Customer alerts are paused.';
  } else {
    dotClass = 'bg-emerald-500';
    label = 'WhatsApp connected';
    shortLabel = 'Live';
    title = 'WhatsApp channel is connected and operational.';
  }

  if (variant === 'row') {
    return (
      <div className="flex items-center justify-between px-3 py-2 text-xs text-on-surface-variant" title={title}>
        <span>WhatsApp channel</span>
        <span className="inline-flex items-center gap-1.5 font-medium text-on-surface">
          <span className={cn('size-2 rounded-full', dotClass)} aria-hidden />
          {shortLabel}
        </span>
      </div>
    );
  }

  return (
    <div
      title={title}
      className="inline-flex h-8 items-center gap-2 rounded-lg border border-border bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface-variant"
    >
      <span className={cn('size-2 rounded-full shrink-0', dotClass)} aria-hidden />
      <span className="hidden lg:inline whitespace-nowrap">{label}</span>
      <span className="lg:hidden whitespace-nowrap">{shortLabel}</span>
    </div>
  );
}
