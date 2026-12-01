import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../../lib/api';
import { toast } from 'sonner';
import {
  Layers,
  Zap,
  DollarSign,
  Clock,
  ShieldCheck,
  CheckCircle2,
  Info,
  Loader2,
  Save,
  RotateCcw,
} from 'lucide-react';

interface OperationalEventRow {
  id: string;
  name: string;
  description: string;
  defaultCategory: 'APPOINTMENT' | 'QUEUE_LIVE' | 'STAGE_STEP' | 'CRITICAL_TURN' | 'POST_VISIT';
  channels: {
    socket: boolean;
    webPush: boolean;
    email: boolean;
    whatsapp: boolean;
    sms: boolean;
  };
  waterfallRule: string;
}

const DEFAULT_OPERATIONAL_EVENTS: OperationalEventRow[] = [
  {
    id: 'OP_01',
    name: 'Online Appointment Confirmed',
    description: 'Triggered when patient books via web widget; attaches .ics calendar invite.',
    defaultCategory: 'APPOINTMENT',
    channels: { socket: false, webPush: true, email: true, whatsapp: false, sms: false },
    waterfallRule: 'Email Primary ($0.0001); Push prompt on completion.',
  },
  {
    id: 'OP_02',
    name: 'Receptionist Phone Booking',
    description: 'Patient booked over phone; has no active browser tab open.',
    defaultCategory: 'APPOINTMENT',
    channels: { socket: false, webPush: false, email: true, whatsapp: true, sms: false },
    waterfallRule: 'Mandatory WhatsApp ($0.0095) with digital ticket link.',
  },
  {
    id: 'OP_03',
    name: '24-Hour Pre-Visit Reminder',
    description: '24h before scheduled appointment with 1-click Confirm / Reschedule.',
    defaultCategory: 'APPOINTMENT',
    channels: { socket: false, webPush: false, email: true, whatsapp: true, sms: false },
    waterfallRule: 'Email primary ($0.0001); WhatsApp fallback if unconfirmed after 12h.',
  },
  {
    id: 'OP_04',
    name: '2-Hour Pre-Visit Reminder',
    description: '2h before visit; ETA reminder and digital check-in prompt.',
    defaultCategory: 'APPOINTMENT',
    channels: { socket: false, webPush: true, email: false, whatsapp: false, sms: false },
    waterfallRule: 'Web Push ($0.00); Skip if already checked in.',
  },
  {
    id: 'OP_05',
    name: 'Doctor Delay Cascade',
    description: 'Staff logs a 15+ minute delay; cascades to downstream scheduled patients.',
    defaultCategory: 'APPOINTMENT',
    channels: { socket: true, webPush: true, email: false, whatsapp: true, sms: false },
    waterfallRule: 'Web Push + Surgical WhatsApp with revised estimated time.',
  },
  {
    id: 'OP_06',
    name: 'Walk-in Kiosk / QR Ticket Issued',
    description: 'Patient checks in at physical tablet or scans entrance QR code.',
    defaultCategory: 'QUEUE_LIVE',
    channels: { socket: true, webPush: true, email: false, whatsapp: true, sms: false },
    waterfallRule: 'Live PWA socket immediate ($0.00); WhatsApp 1-time ticket link if phone provided.',
  },
  {
    id: 'OP_07',
    name: 'Live Queue Position Movement',
    description: 'Queue moves from #5 -> #4 -> #3 -> #2.',
    defaultCategory: 'QUEUE_LIVE',
    channels: { socket: true, webPush: true, email: false, whatsapp: false, sms: false },
    waterfallRule: 'Zero WhatsApp Policy: 100% Live Socket & Web Push ($0.00).',
  },
  {
    id: 'OP_08',
    name: 'Intermediate Journey Stage',
    description: 'Visit advances to Vitals, Triage, Preparation, or Lab.',
    defaultCategory: 'STAGE_STEP',
    channels: { socket: true, webPush: true, email: false, whatsapp: false, sms: false },
    waterfallRule: 'Audio chime + Screen banner ($0.00). Web Push if tab backgrounded.',
  },
  {
    id: 'OP_09',
    name: 'Pre-Intake Form Step',
    description: 'Journey step requires customer to fill consent or medical history form.',
    defaultCategory: 'STAGE_STEP',
    channels: { socket: true, webPush: true, email: false, whatsapp: true, sms: false },
    waterfallRule: 'PWA drawer ($0.00); Surgical WhatsApp link if patient leaves waiting room.',
  },
  {
    id: 'OP_10',
    name: 'Pending Copay / Payment Step',
    description: 'Billing step requires consultation or copay settlement.',
    defaultCategory: 'STAGE_STEP',
    channels: { socket: true, webPush: true, email: false, whatsapp: true, sms: false },
    waterfallRule: 'PWA payment modal ($0.00); WhatsApp secure payment link on request.',
  },
  {
    id: 'OP_11',
    name: 'Ticket Called ("Your Turn Now")',
    description: 'Practitioner clicks "Call Next" with Room and Counter assignment.',
    defaultCategory: 'CRITICAL_TURN',
    channels: { socket: true, webPush: true, email: false, whatsapp: true, sms: false },
    waterfallRule: 'Audio chime + Smart TV. Skip WhatsApp if tab active; send WhatsApp if closed > 60s.',
  },
  {
    id: 'OP_12',
    name: 'Customer Missing / 1st Recall',
    description: 'Doctor marks patient absent from waiting room; 3-min grace timer starts.',
    defaultCategory: 'CRITICAL_TURN',
    channels: { socket: true, webPush: true, email: false, whatsapp: true, sms: false },
    waterfallRule: 'Urgent Push + WhatsApp: "Doctor is waiting for you in Room X".',
  },
  {
    id: 'OP_13',
    name: '2nd Recall Final Warning',
    description: 'Patient has not appeared after 2 minutes; final alert before no-show.',
    defaultCategory: 'CRITICAL_TURN',
    channels: { socket: true, webPush: true, email: false, whatsapp: true, sms: true },
    waterfallRule: 'Surgical WhatsApp + SMS Fallback.',
  },
  {
    id: 'OP_14',
    name: 'Customer Marked No-Show',
    description: 'Patient failed to appear; slot released to next patient.',
    defaultCategory: 'CRITICAL_TURN',
    channels: { socket: false, webPush: false, email: true, whatsapp: true, sms: false },
    waterfallRule: 'Email cancellation notice + instant 1-click rebooking link.',
  },
  {
    id: 'OP_15',
    name: 'Visit Completed & Checkout',
    description: 'Doctor finishes visit; payment finalized and discharge completed.',
    defaultCategory: 'POST_VISIT',
    channels: { socket: true, webPush: false, email: true, whatsapp: false, sms: false },
    waterfallRule: 'PWA 5-star rating popup ($0.00); PDF itemized receipt sent to email.',
  },
  {
    id: 'OP_16',
    name: 'Negative Review Escalation (1-3★)',
    description: 'Customer submits 1, 2, or 3-star rating on post-visit feedback.',
    defaultCategory: 'POST_VISIT',
    channels: { socket: true, webPush: true, email: true, whatsapp: false, sms: false },
    waterfallRule: 'Internal staff escalation; automated manager apology email.',
  },
];

export default function CommunicationMatrixTab() {
  const queryClient = useQueryClient();

  const { data: matrixData, isLoading } = useQuery({
    queryKey: ['communication', 'matrix'],
    queryFn: () => fetchApi('/communication/matrix'),
  });

  const [skipIfTabActive, setSkipIfTabActive] = useState(true);
  const [onlyUrgentWhatsApp, setOnlyUrgentWhatsApp] = useState(true);
  const [maxWhatsAppPerVisit, setMaxWhatsAppPerVisit] = useState(2);
  const [dailySpendCap, setDailySpendCap] = useState(10);
  const [quietHoursEnabled, setQuietHoursEnabled] = useState(false);
  const [quietStart, setQuietStart] = useState('20:00');
  const [quietEnd, setQuietEnd] = useState('07:30');
  const [events, setEvents] = useState<OperationalEventRow[]>(DEFAULT_OPERATIONAL_EVENTS);

  useEffect(() => {
    if (matrixData) {
      if (matrixData.waterfallRules) {
        setSkipIfTabActive(matrixData.waterfallRules.skipWhatsAppIfTabActive ?? true);
        setOnlyUrgentWhatsApp(matrixData.waterfallRules.onlyUrgentWhatsApp ?? false);
        setMaxWhatsAppPerVisit(matrixData.waterfallRules.maxWhatsAppPerVisit ?? 2);
        setDailySpendCap(matrixData.waterfallRules.dailySpendCapUsd ?? 10);
      }
      if (matrixData.quietHours) {
        setQuietHoursEnabled(matrixData.quietHours.enabled ?? false);
        setQuietStart(matrixData.quietHours.startLocalTime || '20:00');
        setQuietEnd(matrixData.quietHours.endLocalTime || '07:30');
      }
      if (matrixData.eventOverrides && Object.keys(matrixData.eventOverrides).length > 0) {
        setEvents((prev) =>
          prev.map((e) => {
            const override = matrixData.eventOverrides[e.id];
            if (override) {
              return { ...e, channels: { ...e.channels, ...override.channels } };
            }
            return e;
          })
        );
      }
    }
  }, [matrixData]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const eventOverrides: Record<string, any> = {};
      events.forEach((e) => {
        eventOverrides[e.id] = { channels: e.channels };
      });

      return fetchApi('/communication/matrix', {
        method: 'POST',
        body: JSON.stringify({
          waterfallRules: {
            skipWhatsAppIfTabActive: skipIfTabActive,
            onlyUrgentWhatsApp,
            tabHeartbeatThresholdSeconds: 30,
            maxWhatsAppPerVisit,
            dailySpendCapUsd: dailySpendCap,
          },
          quietHours: {
            enabled: quietHoursEnabled,
            startLocalTime: quietStart,
            endLocalTime: quietEnd,
            allowUrgentTurnCallsDuringQuietHours: true,
          },
          eventOverrides,
        }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['communication', 'matrix'] });
      toast.success('Communication Matrix & Cost Waterfall rules saved!');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to save communication matrix'),
  });

  const toggleChannel = (eventId: string, channel: 'socket' | 'webPush' | 'email' | 'whatsapp' | 'sms') => {
    setEvents((prev) =>
      prev.map((e) => {
        if (e.id === eventId) {
          return {
            ...e,
            channels: {
              ...e.channels,
              [channel]: !e.channels[channel],
            },
          };
        }
        return e;
      })
    );
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* =========================================================================
          TOP BANNER: COST-ZERO-FIRST WATERFALL GUARDRAILS
         ========================================================================= */}
      <div className="bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-emerald-900 dark:text-emerald-200">
              3-Layer Cost-Zero-First Waterfall Guardrails
            </h3>
            <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-0.5">
              Automatically routes every customer moment to the lowest effective cost layer.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2">
          <label className="flex items-start gap-3 p-3 bg-white/80 dark:bg-zinc-900/80 rounded-xl border border-emerald-100 dark:border-emerald-900/40 cursor-pointer">
            <input
              type="checkbox"
              checked={skipIfTabActive}
              onChange={(e) => setSkipIfTabActive(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
            />
            <div>
              <div className="text-xs font-bold text-zinc-900 dark:text-white">Active Tab Suppression</div>
              <div className="text-[11px] text-zinc-500 mt-0.5">
                Skip paid WhatsApp if customer is on live web tab (Redis heartbeat).
              </div>
            </div>
          </label>

          <label className="flex items-start gap-3 p-3 bg-white/80 dark:bg-zinc-900/80 rounded-xl border border-emerald-100 dark:border-emerald-900/40 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyUrgentWhatsApp}
              onChange={(e) => setOnlyUrgentWhatsApp(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
            />
            <div>
              <div className="text-xs font-bold text-zinc-900 dark:text-white">Surgical "Your Turn" Only</div>
              <div className="text-[11px] text-zinc-500 mt-0.5">
                Only send WhatsApp for turn calls if Web Push fails or device is locked.
              </div>
            </div>
          </label>

          <div className="p-3 bg-white/80 dark:bg-zinc-900/80 rounded-xl border border-emerald-100 dark:border-emerald-900/40">
            <div className="text-xs font-bold text-zinc-900 dark:text-white mb-1">Max WhatsApp / Visit</div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                max="5"
                value={maxWhatsAppPerVisit}
                onChange={(e) => setMaxWhatsAppPerVisit(Number(e.target.value))}
                className="w-16 px-2 py-1 text-xs font-bold rounded-lg border border-border dark:border-dark-border bg-white dark:bg-zinc-900"
              />
              <span className="text-[11px] text-zinc-500">messages max</span>
            </div>
          </div>

          <div className="p-3 bg-white/80 dark:bg-zinc-900/80 rounded-xl border border-emerald-100 dark:border-emerald-900/40">
            <div className="text-xs font-bold text-zinc-900 dark:text-white mb-1">Daily WhatsApp Spend Cap</div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-zinc-400">$</span>
              <input
                type="number"
                min="1"
                max="100"
                value={dailySpendCap}
                onChange={(e) => setDailySpendCap(Number(e.target.value))}
                className="w-20 px-2 py-1 text-xs font-bold rounded-lg border border-border dark:border-dark-border bg-white dark:bg-zinc-900"
              />
              <span className="text-[11px] text-zinc-500">/ day</span>
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          THE 16 OPERATIONAL EVENTS MATRIX TABLE
         ========================================================================= */}
      <div className="bg-surface dark:bg-dark-surface border border-border dark:border-dark-border rounded-2xl shadow-sm overflow-hidden">
        <div className="p-6 border-b border-border dark:border-dark-border flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-on-surface dark:text-white">
              Lifecycle Communication Operations (16 Operational Events)
            </h3>
            <p className="text-xs text-on-surface-variant dark:text-zinc-400 mt-0.5">
              Configure which channels fire for each specific stage and customer edge case.
            </p>
          </div>

          <button
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
            className="px-5 py-2 text-xs font-bold rounded-xl bg-primary hover:bg-primary/90 text-white transition-colors flex items-center gap-1.5 shadow-sm self-start md:self-auto"
          >
            {saveMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Matrix Configuration
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-zinc-50 dark:bg-zinc-900/60 text-[11px] font-bold text-zinc-500 uppercase tracking-wider border-b border-border dark:border-dark-border">
                <th className="py-3 px-4 w-12">ID</th>
                <th className="py-3 px-4">Operational Event & Trigger</th>
                <th className="py-3 px-3 text-center">
                  Live Socket<br />
                  <span className="text-[10px] font-normal text-emerald-600">($0.00)</span>
                </th>
                <th className="py-3 px-3 text-center">
                  Web Push<br />
                  <span className="text-[10px] font-normal text-purple-600">($0.00)</span>
                </th>
                <th className="py-3 px-3 text-center">
                  Email SES<br />
                  <span className="text-[10px] font-normal text-blue-600">($0.0001)</span>
                </th>
                <th className="py-3 px-3 text-center">
                  WhatsApp<br />
                  <span className="text-[10px] font-normal text-emerald-600">($0.0095)</span>
                </th>
                <th className="py-3 px-3 text-center">
                  Fallback SMS<br />
                  <span className="text-[10px] font-normal text-amber-600">($0.035)</span>
                </th>
                <th className="py-3 px-4">Waterfall Execution Logic</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border dark:divide-dark-border text-xs">
              {events.map((evt) => (
                <tr key={evt.id} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-900/30 transition-colors">
                  <td className="py-3.5 px-4 font-mono font-bold text-zinc-400">{evt.id}</td>
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-on-surface dark:text-white">{evt.name}</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5">{evt.description}</div>
                  </td>
                  <td className="py-3.5 px-3 text-center">
                    <input
                      type="checkbox"
                      checked={evt.channels.socket}
                      onChange={() => toggleChannel(evt.id, 'socket')}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                  </td>
                  <td className="py-3.5 px-3 text-center">
                    <input
                      type="checkbox"
                      checked={evt.channels.webPush}
                      onChange={() => toggleChannel(evt.id, 'webPush')}
                      className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500 cursor-pointer"
                    />
                  </td>
                  <td className="py-3.5 px-3 text-center">
                    <input
                      type="checkbox"
                      checked={evt.channels.email}
                      onChange={() => toggleChannel(evt.id, 'email')}
                      className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                  </td>
                  <td className="py-3.5 px-3 text-center">
                    <input
                      type="checkbox"
                      checked={evt.channels.whatsapp}
                      onChange={() => toggleChannel(evt.id, 'whatsapp')}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                  </td>
                  <td className="py-3.5 px-3 text-center">
                    <input
                      type="checkbox"
                      checked={evt.channels.sms}
                      onChange={() => toggleChannel(evt.id, 'sms')}
                      className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 cursor-pointer"
                    />
                  </td>
                  <td className="py-3.5 px-4 text-[11px] text-zinc-600 dark:text-zinc-400 font-medium">
                    {evt.waterfallRule}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

