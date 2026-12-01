import React, { useEffect, useRef } from 'react';
import {
  Bell,
  BellRing,
  CalendarPlus,
  CheckCircle2,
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
  stageName?: string;
  isServing?: boolean;
  isCompleted?: boolean;
  whatsappConnected?: boolean;
  hasEmail?: boolean;
  onAddToCalendar?: () => void;
  compact?: boolean;
}

export function CustomerLiveAlertsBar({
  ticketId = '',
  tenantId = '',
  stageName,
  isServing = false,
  isCompleted = false,
  whatsappConnected,
  hasEmail,
  onAddToCalendar,
  compact = false,
}: CustomerLiveAlertsBarProps) {
  const {
    isPushSupported,
    isPushSubscribed,
    isPushLoading,
    isIOSNonStandalone,
    isWakeLockActive,
    subscribeToPush,
    playChime,
  } = useTicketTracker({
    ticketId,
    tenantId,
    initialStageName: stageName,
    isCompleted,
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
      className={`rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md shadow-xs ${
        compact ? 'p-3 space-y-2.5' : 'p-3.5 sm:p-4 space-y-3'
      }`}
    >
      {/* Status & Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 text-[11px] font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Live Sync Active
          </span>

          {isWakeLockActive && (
            <span
              title="Screen kept awake automatically while tracking your turn"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 text-[11px] font-semibold"
            >
              <Smartphone className="w-3 h-3" />
              Screen Awake
            </span>
          )}

          <button
            type="button"
            onClick={playChime}
            title="Test turn-called alert chime"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-700 text-[11px] font-semibold transition-colors"
          >
            <Volume2 className="w-3 h-3" />
            <span className="hidden xs:inline">Test Chime</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {onAddToCalendar && (
            <button
              type="button"
              onClick={onAddToCalendar}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-[11px] font-bold transition-colors"
            >
              <CalendarPlus className="w-3.5 h-3.5 text-indigo-500" />
              <span>.ics</span>
            </button>
          )}

          {isPushSupported && isPushSubscribed ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600/10 dark:bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Push Alerts On
            </span>
          ) : isPushSupported ? (
            <button
              type="button"
              onClick={subscribeToPush}
              disabled={isPushLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold shadow-xs transition-all active:scale-95 disabled:opacity-60"
            >
              {isPushLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <BellRing className="w-3.5 h-3.5" />
              )}
              <span>Enable Lock-Screen Push</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Omnichannel Delivery Transparency Bar */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-zinc-800/80 text-[11px] text-slate-500 dark:text-zinc-400">
        <span className="inline-flex items-center gap-1 font-medium">
          <Bell className="w-3 h-3 text-indigo-500 shrink-0" />
          Live PWA updates
        </span>
        <span className="text-slate-300 dark:text-zinc-700">·</span>
        <span className="inline-flex items-center gap-1 font-medium">
          <Mail className="w-3 h-3 text-blue-500 shrink-0" />
          {hasEmail === false ? 'Email receipt if provided' : 'Email & calendar pass'}
        </span>
        {whatsappConnected !== false && (
          <>
            <span className="text-slate-300 dark:text-zinc-700">·</span>
            <span className="inline-flex items-center gap-1 font-medium">
              <MessageSquare className="w-3 h-3 text-emerald-500 shrink-0" />
              WhatsApp if off-tab
            </span>
          </>
        )}
        <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-slate-400 dark:text-zinc-500">
          <ShieldCheck className="w-3 h-3" />
          Real-time
        </span>
      </div>

      {/* iOS Safari Install Prompt for Push Support */}
      {isIOSNonStandalone && !isPushSubscribed && (
        <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/50 text-[11px] text-blue-800 dark:text-blue-200 leading-relaxed">
          <strong>iPhone / iPad Tip:</strong> Tap{' '}
          <span className="font-bold">Share</span> →{' '}
          <span className="font-bold">Add to Home Screen</span> to unlock lock-screen queue alerts.
        </div>
      )}
    </div>
  );
}

