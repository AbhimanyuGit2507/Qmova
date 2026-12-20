import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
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
  VolumeX,
  X,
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
  connectionState?: 'live' | 'reconnecting' | 'offline' | 'paused';
  secondsAgo?: number;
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
  connectionState = 'live',
  secondsAgo = 0,
}: CustomerLiveAlertsBarProps) {
  const pushAllowed = pwaEnabled !== false && webPushEnabled !== false;

  const {
    isPushSupported,
    isPushSubscribed,
    isPushLoading,
    permissionState,
    pushError,
    chimeMuted,
    toggleChimeMute,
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

  const [iosDismissed, setIosDismissed] = useState(false);
  const prevServingRef = useRef<boolean>(isServing);

  useEffect(() => {
    if (isServing && !prevServingRef.current && !chimeMuted) {
      playChime();
    }
    prevServingRef.current = isServing;
  }, [isServing, chimeMuted, playChime]);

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
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold ${
              connectionState === 'offline'
                ? 'bg-danger-soft text-danger border-danger/20'
                : connectionState === 'reconnecting'
                  ? 'bg-warning-soft text-warning border-warning/20'
                  : 'bg-success-soft text-success border-success/20'
            }`}
          >
            <span
              className={`size-1.5 rounded-full motion-safe:animate-pulse ${
                connectionState === 'offline'
                  ? 'bg-danger'
                  : connectionState === 'reconnecting'
                    ? 'bg-warning'
                    : 'bg-success'
              }`}
              aria-hidden="true"
            />
            {connectionState === 'offline'
              ? 'Offline'
              : connectionState === 'reconnecting'
                ? 'Reconnecting…'
                : secondsAgo > 2
                  ? `Live · ${secondsAgo}s ago`
                  : 'Live Sync'}
          </span>

          {isWakeLockActive && (
            <span
              title="Screen kept awake automatically while tracking your turn"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-warning-soft text-warning border border-warning/20 text-[11px] font-semibold"
            >
              <Smartphone className="size-3" aria-hidden="true" />
              Screen Awake
            </span>
          )}

          <button
            type="button"
            onClick={toggleChimeMute}
            aria-label={chimeMuted ? 'Unmute alert chime' : 'Mute alert chime'}
            aria-pressed={chimeMuted}
            className="inline-flex items-center gap-1.5 min-h-11 px-3 py-1 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface-variant text-[11px] font-semibold transition-colors cursor-pointer"
          >
            {chimeMuted ? (
              <VolumeX className="size-3.5 text-warning" aria-hidden="true" />
            ) : (
              <Volume2 className="size-3.5" aria-hidden="true" />
            )}
            <span>{chimeMuted ? 'Muted' : 'Sound On'}</span>
          </button>

          {!chimeMuted && (
            <button
              type="button"
              onClick={playChime}
              aria-label="Test turn-called alert chime"
              className="inline-flex items-center gap-1.5 min-h-11 px-3 py-1 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface-variant text-[11px] font-semibold transition-colors cursor-pointer"
            >
              <span>Test Chime</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onAddToCalendar && (
            <button
              type="button"
              onClick={onAddToCalendar}
              className="inline-flex items-center gap-1.5 min-h-11 px-3 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-bold transition-colors cursor-pointer"
            >
              <CalendarPlus className="size-3.5 text-primary" aria-hidden="true" />
              <span>.ics</span>
            </button>
          )}

          {pwaEnabled !== false && canInstallPwa && (
            <button
              type="button"
              onClick={promptInstall}
              className="inline-flex items-center gap-1.5 min-h-11 px-3 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-bold transition-colors cursor-pointer"
            >
              <Download className="size-3.5 text-primary" aria-hidden="true" />
              <span>Install App</span>
            </button>
          )}

          {pushAllowed && isPushSupported && isPushSubscribed ? (
            <span className="inline-flex items-center gap-1.5 min-h-11 px-3 py-1.5 rounded-xl bg-success-soft border border-success/30 text-success text-xs font-bold">
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
              Push Alerts On
            </span>
          ) : pushAllowed && isPushSupported && permissionState === 'denied' ? (
            <span className="inline-flex items-center gap-1.5 min-h-11 px-3 py-1.5 rounded-xl bg-warning-soft border border-warning/30 text-warning text-xs font-semibold">
              <BellOff className="size-3.5" aria-hidden="true" />
              Alerts Blocked in Browser
            </span>
          ) : pushAllowed && isPushSupported ? (
            <button
              type="button"
              onClick={subscribeToPush}
              disabled={isPushLoading}
              className="inline-flex items-center gap-1.5 min-h-11 px-3.5 py-1.5 rounded-xl font-bold shadow-xs transition-opacity disabled:opacity-60 cursor-pointer text-xs"
              style={{
                backgroundColor: 'var(--brand, var(--primary))',
                color: 'var(--brand-fg, #ffffff)',
              }}
            >
              {isPushLoading ? (
                <Loader2 className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <BellRing className="size-3.5" aria-hidden="true" />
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

      {/* Permission Denied / Push Error Recovery Hint */}
      {pushAllowed && (permissionState === 'denied' || pushError) && (
        <div className="p-2.5 rounded-xl bg-warning-soft/70 border border-warning/25 text-[11px] text-on-surface leading-relaxed">
          {permissionState === 'denied' ? (
            <>
              <strong>Notifications blocked:</strong> Open your browser&apos;s site settings (lock icon in address bar) and allow Notifications for lock-screen turn alerts.
            </>
          ) : (
            pushError
          )}
        </div>
      )}

      {/* iOS Safari Install Prompt for Push Support */}
      {pwaEnabled !== false && isIOSNonStandalone && !isPushSubscribed && !iosDismissed && (
        <div className="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-info-soft/70 border border-info/20 text-[11px] text-on-surface leading-relaxed">
          <div>
            <strong>Add to Home Screen:</strong>{' '}
            {pwaPromptMessage ||
              'Tap Share → Add to Home Screen in Safari to unlock lock-screen queue alerts.'}
          </div>
          <button
            type="button"
            onClick={() => setIosDismissed(true)}
            aria-label="Dismiss install hint"
            className="shrink-0 rounded-lg p-1 text-on-surface-variant hover:bg-info/10 cursor-pointer"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
