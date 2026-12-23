import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Users } from 'lucide-react';
import type { TvDisplayConfig } from '@yq/shared';
import { formatBranchTime } from '@/lib/branch-time';
import { waitMinutes } from '@/lib/tv-wait';
import {
  formatTvCustomerName,
  type CalledToken,
  type TvPrivacyMode,
  type TvQueueInfo,
  type UpcomingToken,
} from './tv-types';

interface TvQueueSidePanelProps {
  upcomingTokens: UpcomingToken[];
  recentlyServed: CalledToken[];
  /** Nothing could be loaded: an empty list here says nothing about the line. */
  unavailable?: boolean;
  currentTime: Date | null;
  queueInfo: TvQueueInfo | null;
  tvPrivacyMode: TvPrivacyMode;
  tvDisplay: Required<TvDisplayConfig>;
  isDaylight: boolean;
  cardClass: string;
  subtleSurface: string;
  mutedText: string;
}

export function TvQueueSidePanel({
  upcomingTokens,
  recentlyServed,
  unavailable = false,
  currentTime,
  queueInfo,
  tvPrivacyMode,
  tvDisplay,
  isDaylight,
  cardClass,
  subtleSurface,
  mutedText,
}: TvQueueSidePanelProps) {
  return (
    <section className="col-span-12 lg:col-span-5 flex flex-col gap-4 h-full min-h-0">
      {/* 1. NEXT UP IN LINE */}
      <div className={`flex-1 rounded-3xl border p-5 flex flex-col overflow-hidden ${cardClass}`}>
        <div
          className={`flex items-center justify-between pb-3 mb-3 border-b shrink-0 ${
            isDaylight ? 'border-slate-200' : 'border-zinc-800'
          }`}
        >
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-sky-500" />
            <h3 className="text-xs font-black uppercase tracking-[0.2em]">
              Next Up in Queue
            </h3>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-500 border border-sky-500/30">
            {unavailable ? 'Not known' : `${upcomingTokens.length} in Line`}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 min-h-0">
          <AnimatePresence initial={false}>
            {upcomingTokens.slice(0, 6).map((t, idx) => {
              const isScheduled =
                t.currentState === 'SCHEDULED' ||
                t.currentState === 'CREATED' ||
                !!t.scheduledTime;
              const schedDate = t.scheduledTime ? new Date(t.scheduledTime) : null;
              const minsUntil =
                schedDate && currentTime
                  ? Math.round((schedDate.getTime() - currentTime.getTime()) / 60000)
                  : null;
              const timeFormatted = schedDate
                ? formatBranchTime(schedDate, queueInfo?.timezone, {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : null;

              return (
                <motion.div
                  key={t.id}
                  layout
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.2 }}
                  className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-all ${subtleSurface}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 font-mono ${
                        idx === 0
                          ? 'bg-amber-500/20 text-amber-500 border border-amber-500/40'
                          : isScheduled
                            ? 'bg-sky-500/20 text-sky-500 border border-sky-500/30'
                            : 'bg-zinc-500/15 opacity-80'
                      }`}
                    >
                      #{idx + 1}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-black font-mono text-base text-amber-500 tabular-nums">
                          {t.displayId}
                        </span>
                        <span
                          className={`text-xs px-2 py-0.5 rounded font-bold uppercase tracking-wider ${
                            isScheduled
                              ? 'bg-sky-500/15 text-sky-500 border border-sky-500/30'
                              : t.currentState === 'CHECKED_IN'
                                ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                                : 'bg-zinc-500/15 opacity-80'
                          }`}
                        >
                          {isScheduled
                            ? `Slot: ${timeFormatted || 'Booked'}`
                            : t.currentState === 'CHECKED_IN'
                              ? 'Checked In'
                              : 'Waiting'}
                        </span>
                      </div>
                      <p className="text-base font-bold truncate mt-0.5">
                        {tvPrivacyMode === 'TICKET_ONLY'
                          ? t.serviceName || t.queueName || 'Waiting Visitor'
                          : formatTvCustomerName(t.customerName, tvPrivacyMode)}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className={`text-xs font-semibold block truncate max-w-[130px] ${mutedText}`}>
                      {t.serviceName || t.queueName || 'General'}
                    </span>
                    {tvDisplay.showEstimatedWait && (
                      <span className={`text-xs font-mono font-medium ${mutedText}`}>
                        {isScheduled && minsUntil !== null
                          ? minsUntil <= 0
                            ? 'Ready now'
                            : `in ${minsUntil}m`
                          : idx === 0
                            ? 'Next caller'
                            : `~${waitMinutes(upcomingTokens.slice(0, idx))}m wait`}
                      </span>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>

          {upcomingTokens.length === 0 && (
            <div className={`h-full flex flex-col items-center justify-center text-center p-6 ${mutedText}`}>
              <Users className="w-8 h-8 mb-2 opacity-40" />
              <p className="text-sm font-semibold">{unavailable ? 'Could not load the queue' : 'No customers waiting'}</p>
              <p className="text-xs opacity-75 mt-0.5">
                {unavailable ? 'Please ask at the desk for your place in line' : 'The queue is currently clear'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* 2. RECENTLY PROCESSED */}
      {tvDisplay.showRecentlyServed && (
        <div className={`h-[38%] rounded-3xl border p-5 flex flex-col overflow-hidden ${cardClass}`}>
          <div
            className={`flex items-center justify-between pb-2.5 mb-2.5 border-b shrink-0 ${
              isDaylight ? 'border-slate-200' : 'border-zinc-800'
            }`}
          >
            <h3 className={`text-xs font-black uppercase tracking-[0.2em] ${mutedText}`}>
              At Desks / Recent
            </h3>
            <span className={`text-xs font-mono ${mutedText}`}>
              {recentlyServed.length} history
            </span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-0">
            <AnimatePresence initial={false}>
              {recentlyServed.slice(0, 4).map((t, idx) => (
                <motion.div
                  key={t.id + idx}
                  layout
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.9 }}
                  exit={{ opacity: 0 }}
                  className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${subtleSurface}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono font-bold text-sm">{t.displayId}</span>
                    {tvPrivacyMode !== 'TICKET_ONLY' && (
                      <span className={`font-medium truncate max-w-[100px] ${mutedText}`}>
                        {formatTvCustomerName(t.customerName, tvPrivacyMode)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`text-xs font-medium ${mutedText}`}>
                      → {t.resourceName}
                    </span>
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                        t.currentState === 'COMPLETED'
                          ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/20'
                          : t.currentState === 'IN_SERVICE'
                            ? 'bg-amber-500/15 text-amber-500 border border-amber-500/20'
                            : 'bg-zinc-500/15 opacity-75'
                      }`}
                    >
                      {t.currentState === 'COMPLETED'
                        ? 'Done'
                        : t.currentState === 'IN_SERVICE'
                          ? 'In Service'
                          : 'Called'}
                    </span>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {recentlyServed.length === 0 && (
              <div className={`h-full flex items-center justify-center text-xs italic ${mutedText}`}>
                {unavailable ? 'Not available right now' : 'No recent activity recorded'}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
