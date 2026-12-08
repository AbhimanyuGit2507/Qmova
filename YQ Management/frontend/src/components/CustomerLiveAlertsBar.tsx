import React, { useEffect, useRef } from 'react';
import {
  Bell,
  BellRing,
  CalendarPlus,
  CheckCircle2,
  Download,
  Loader2,
  Mail,
  MessageSquare,
  ShieldCheck,
  Smartphone,
  Volume2,
} from 'lucide-react';
import { useTicketTracker } from '../hooks/useTicketTracker';

export interface CustomerLiveAlertsBarProps {
  ticketId?: string;
  tenantId?: string;
  customerPhone?: string;
  stageName?: string;
  isServing?: boolean;
  isCompleted?: boolean;
  whatsappConnected?: boolean;
  hasEmail?: boolean;
  pwaEnabled?: boolean;
  webPushEnabled?: boolean;
  emailEnabled?: boolean;
  pwaPromptMessage?: string;
  onAddToCalendar?: () => void;
  compact?: boolean;
}

export function CustomerLiveAlertsBar({
  ticketId = '',
  tenantId = '',
  customerPhone,
  stageName,
  isServing = false,
  isCompleted = false,
  whatsappConnected,
  hasEmail,
  pwaEnabled = true,
  webPushEnabled = true,
  emailEnabled = true,
  pwaPromptMessage,
  onAddToCalendar,
  compact = false,
}: CustomerLiveAlertsBarProps) {
  const pushAllowed = pwaEnabled !== false && webPushEnabled !== false;

  const {
    isPushSupported,
    isPushSubscribed,
    isPushLoading,
    isIOSNonStandalone,
    isWakeLockActive,
    canInstallPwa,
    promptInstall,
    subscribeToPush,
    playChime,
  } = useTicketTracker({
    ticketId,
    tenantId,
    customerPhone,
    initialStageName: stageName,
    isCompleted,
    pushEnabled: pushAllowed,
  });

  const prevServingRef = useRef<boolean>(isServing);

  useEffect(() => {
    if (isServing && !prevServingRef.current) {
      playChime();
    }
    prevServingRef.current = isServing;
  }, [isServing, playChime]);

  if (!ticketId || !tenantId || isCompleted) {
    return null;
  }

  return (
    <div
      className={`rounded-2xl border border-border bg-card/95 backdrop-blur-md shadow-xs ${
        compact ? 'p-3 space-y-2.5' : 'p-3.5 sm:p-4 space-y-3'
      }`}
    >
      {/* Status & Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-soft text-success border border-success/20 text-[11px] font-bold">
            <span className="size-1.5 rounded-full bg-success animate-pulse" />
            Live Sync
          </span>

          {isWakeLockActive && (
            <span
              title="Screen kept awake automatically while tracking your turn"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-warning-soft text-warning border border-warning/20 text-[11px] font-semibold"
            >
              <Smartphone className="size-3" />
              Screen Awake
            </span>
          )}

          <button
            type="button"
            onClick={playChime}
            title="Test turn-called alert chime"
            className="inline-flex items-center gap-1 min-h-8 px-2.5 py-1 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface-variant text-[11px] font-semibold transition-colors cursor-pointer"
          >
            <Volume2 className="size-3" />
            <span className="hidden sm:inline">Test Chime</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onAddToCalendar && (
            <button
              type="button"
              onClick={onAddToCalendar}
              className="inline-flex items-center gap-1.5 min-h-9 px-2.5 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-[11px] font-bold transition-colors cursor-pointer"
            >
              <CalendarPlus className="size-3.5 text-primary" />
              <span>.ics</span>
            </button>
          )}

          {pwaEnabled !== false && canInstallPwa && (
            <button
              type="button"
              onClick={promptInstall}
              className="inline-flex items-center gap-1.5 min-h-9 px-2.5 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-[11px] font-bold transition-colors cursor-pointer"
            >
              <Download className="size-3.5 text-primary" />
              <span>Install App</span>
            </button>
          )}

          {pushAllowed && isPushSupported && isPushSubscribed ? (
            <span className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-xl bg-success-soft border border-success/30 text-success text-[11px] font-bold">
              <CheckCircle2 className="size-3.5" />
              Push Alerts On
            </span>
          ) : pushAllowed && isPushSupported ? (
            <button
              type="button"
              onClick={subscribeToPush}
              disabled={isPushLoading}
              className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-xl bg-primary hover:opacity-90 text-white text-[11px] font-bold shadow-xs transition-opacity active:scale-95 disabled:opacity-60 cursor-pointer"
              style={{
                backgroundColor: 'var(--brand, var(--primary))',
                color: 'var(--brand-fg, #ffffff)',
              }}
            >
              {isPushLoading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <BellRing className="size-3.5" />
              )}
              <span>Enable Lock-Screen Push</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Omnichannel Delivery Transparency Bar */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60 text-[11px] text-on-surface-variant">
        <span className="inline-flex items-center gap-1 font-medium">
          <Bell className="size-3 text-primary shrink-0" />
          Live updates
        </span>
        {emailEnabled !== false && (
          <>
            <span className="text-outline-variant">·</span>
            <span className="inline-flex items-center gap-1 font-medium">
              <Mail className="size-3 text-info shrink-0" />
              {hasEmail === false ? 'Email receipt if provided' : 'Email & calendar pass'}
            </span>
          </>
        )}
        {whatsappConnected !== false && Boolean(customerPhone) && (
          <>
            <span className="text-outline-variant">·</span>
            <span className="inline-flex items-center gap-1 font-medium">
              <MessageSquare className="size-3 text-success shrink-0" />
              WhatsApp if off-tab
            </span>
          </>
        )}
        <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-on-surface-variant/80">
          <ShieldCheck className="size-3" />
          Real-time
        </span>
      </div>

      {/* iOS Safari Install Prompt for Push Support */}
      {pwaEnabled !== false && isIOSNonStandalone && !isPushSubscribed && (
        <div className="p-2.5 rounded-xl bg-info-soft/70 border border-info/20 text-[11px] text-on-surface leading-relaxed">
          <strong>Add to Home Screen:</strong>{' '}
          {pwaPromptMessage ||
            'Tap Share → Add to Home Screen in Safari to unlock lock-screen queue alerts.'}
        </div>
      )}
    </div>
  );
}
