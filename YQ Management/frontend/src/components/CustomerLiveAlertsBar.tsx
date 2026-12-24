import React, { useEffect, useRef, useState } from 'react';
import { BellRing, CalendarPlus, CheckCircle2, Download, Loader2, Volume2, VolumeX, X } from 'lucide-react';
import { tr, useLanguage } from '@/lib/i18n';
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
  connectionState?: 'live' | 'reconnecting' | 'offline' | 'paused';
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
  connectionState = 'live',
}: CustomerLiveAlertsBarProps) {
  useLanguage();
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

  const button =
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60';
  const quiet = `${button} border border-border bg-card text-on-surface hover:bg-surface-container`;
  // Only promise a message that will really be sent.
  const alsoBy = [
    whatsappConnected === true && customerPhone ? tr("We'll also message you on WhatsApp.") : null,
    emailEnabled !== false && hasEmail ? tr("We'll also email you.") : null,
  ].filter(Boolean);

  return (
    <section
      aria-label={tr('How we tell you')}
      className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-xs"
    >
      {connectionState === 'offline' && (
        <p role="status" className="rounded-xl bg-danger-soft p-2.5 text-xs font-semibold text-danger">
          {tr('You are offline. This page updates again when you are back.')}
        </p>
      )}

      {pushAllowed && isPushSupported && isPushSubscribed ? (
        <p className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-success-soft px-3 text-sm font-semibold text-success">
          <CheckCircle2 className="size-4" aria-hidden="true" />
          {tr("Alerts are on. You can close this page.")}
        </p>
      ) : pushAllowed && isPushSupported && permissionState !== 'denied' ? (
        <button
          type="button"
          onClick={subscribeToPush}
          disabled={isPushLoading}
          className={`${button} w-full`}
          style={{ backgroundColor: 'var(--brand, var(--primary))', color: 'var(--brand-fg, #ffffff)' }}
        >
          {isPushLoading ? (
            <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
          ) : (
            <BellRing className="size-4" aria-hidden="true" />
          )}
          {tr("Alert me when it's my turn")}
        </button>
      ) : (
        <p className="text-sm text-on-surface-variant">{tr('Keep this page open. It updates by itself and plays a sound when it is your turn.')}</p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            // Turning sound on plays it once, so people know what to listen for.
            if (chimeMuted) playChime();
            toggleChimeMute();
          }}
          aria-pressed={!chimeMuted}
          className={quiet}
        >
          {chimeMuted ? <VolumeX className="size-4" aria-hidden="true" /> : <Volume2 className="size-4" aria-hidden="true" />}
          {chimeMuted ? tr('Sound is off') : tr('Sound is on')}
        </button>
        {onAddToCalendar && (
          <button type="button" onClick={onAddToCalendar} className={quiet}>
            <CalendarPlus className="size-4" aria-hidden="true" />
            {tr('Add to calendar')}
          </button>
        )}
        {pwaEnabled !== false && canInstallPwa && (
          <button type="button" onClick={promptInstall} className={quiet}>
            <Download className="size-4" aria-hidden="true" />
            {tr('Save to home screen')}
          </button>
        )}
      </div>

      {alsoBy.length > 0 && <p className="text-xs text-on-surface-variant">{alsoBy.join(' ')}</p>}

      {pushAllowed && permissionState === 'denied' && (
        <p className="rounded-xl bg-warning-soft p-2.5 text-xs text-on-surface">
          {tr('Alerts are blocked in this browser. Allow notifications for this site in your browser settings to get them.')}
        </p>
      )}
      {pushAllowed && permissionState !== 'denied' && pushError && (
        <p role="alert" className="rounded-xl bg-warning-soft p-2.5 text-xs text-on-surface">{pushError}</p>
      )}

      {pwaEnabled !== false && isIOSNonStandalone && !isPushSubscribed && !iosDismissed && (
        <div className="flex items-start justify-between gap-2 rounded-xl bg-info-soft/70 p-2.5 text-xs text-on-surface">
          <p>
            {pwaPromptMessage || tr('On iPhone: tap Share, then Add to Home Screen, to get alerts when the screen is locked.')}
          </p>
          <button
            type="button"
            onClick={() => setIosDismissed(true)}
            aria-label={tr('Close')}
            className="-m-2 grid size-11 shrink-0 place-items-center rounded-lg text-on-surface-variant hover:bg-info/10 cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
}
