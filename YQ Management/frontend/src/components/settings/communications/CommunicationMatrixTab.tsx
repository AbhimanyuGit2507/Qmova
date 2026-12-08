import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2, Save, Zap } from 'lucide-react';
import { fetchApi } from '../../../lib/api';
import {
  Badge,
  Button,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
} from '../../ui';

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
    channels: { socket: true, webPush: true, email: false, whatsapp: true, sms: false },
    waterfallRule: 'Urgent Push + WhatsApp final warning.',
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
          }),
        );
      }
    }
  }, [matrixData]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const eventOverrides: Record<string, AnyFixMe> = {};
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
    onError: (err: AnyFixMe) => toast.error(err.message || 'Failed to save communication matrix'),
  });

  const toggleChannel = (
    eventId: string,
    channel: 'socket' | 'webPush' | 'email' | 'whatsapp' | 'sms',
  ) => {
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
      }),
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12 text-on-surface-variant">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Cost-Zero-First Waterfall Guardrails */}
      <SectionCard>
        <SectionCardHeader
          icon={<Zap className="text-success" />}
          title="3-Layer Cost-Zero-First Waterfall Guardrails"
          description="Automatically routes each customer notification to the lowest effective cost layer."
          actions={
            <Badge tone="success" size="sm">
              Cost Optimization
            </Badge>
          }
        />

        <SectionCardBody>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-surface-container-low p-3.5 transition-colors hover:border-outline-variant">
              <input
                type="checkbox"
                checked={skipIfTabActive}
                onChange={(e) => setSkipIfTabActive(e.target.checked)}
                className="mt-0.5 size-4 shrink-0 rounded border-input accent-primary"
              />
              <div>
                <div className="text-xs font-semibold text-on-surface">Active Tab Suppression</div>
                <div className="mt-0.5 text-xs leading-snug text-on-surface-variant">
                  Skip paid WhatsApp if customer is on a live web tab.
                </div>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-surface-container-low p-3.5 transition-colors hover:border-outline-variant">
              <input
                type="checkbox"
                checked={onlyUrgentWhatsApp}
                onChange={(e) => setOnlyUrgentWhatsApp(e.target.checked)}
                className="mt-0.5 size-4 shrink-0 rounded border-input accent-primary"
              />
              <div>
                <div className="text-xs font-semibold text-on-surface">
                  Surgical &ldquo;Your Turn&rdquo; Only
                </div>
                <div className="mt-0.5 text-xs leading-snug text-on-surface-variant">
                  Send WhatsApp for turn calls only if Web Push fails or screen is locked.
                </div>
              </div>
            </label>

            <div className="space-y-1.5 rounded-xl border border-border bg-surface-container-low p-3.5">
              <div className="text-xs font-semibold text-on-surface">Max WhatsApp / Visit</div>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={0}
                  max={5}
                  value={maxWhatsAppPerVisit}
                  onChange={(e) => setMaxWhatsAppPerVisit(Number(e.target.value))}
                  className="h-8 w-16 text-center text-xs font-semibold tabular-nums"
                />
                <span className="text-xs text-on-surface-variant">messages max</span>
              </div>
            </div>

            <div className="space-y-1.5 rounded-xl border border-border bg-surface-container-low p-3.5">
              <div className="text-xs font-semibold text-on-surface">Daily WhatsApp Spend Cap</div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-on-surface-variant">$</span>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={dailySpendCap}
                  onChange={(e) => setDailySpendCap(Number(e.target.value))}
                  className="h-8 w-20 text-center text-xs font-semibold tabular-nums"
                />
                <span className="text-xs text-on-surface-variant">/ day</span>
              </div>
            </div>
          </div>
        </SectionCardBody>
      </SectionCard>

      {/* Operational Events Matrix */}
      <SectionCard>
        <SectionCardHeader
          title="Lifecycle Communication Operations (16 Events)"
          description="Configure which channels fire for each operational stage and edge case."
          actions={
            <Button
              type="button"
              size="sm"
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending}
              loading={saveMutation.isPending}
            >
              {saveMutation.isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Save className="size-3.5" />
              )}
              Save Matrix Configuration
            </Button>
          }
        />

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 bg-surface-container-low">
              <tr className="border-b border-border text-xs font-medium text-on-surface-variant">
                <th className="w-16 px-4 py-3">ID</th>
                <th className="px-4 py-3">Operational Event &amp; Trigger</th>
                <th className="px-3 py-3 text-center">
                  Live Socket
                  <span className="block text-[10px] font-normal text-success">($0.00)</span>
                </th>
                <th className="px-3 py-3 text-center">
                  Web Push
                  <span className="block text-[10px] font-normal text-primary">($0.00)</span>
                </th>
                <th className="px-3 py-3 text-center">
                  Email SES
                  <span className="block text-[10px] font-normal text-on-surface-variant">
                    ($0.0001)
                  </span>
                </th>
                <th className="px-3 py-3 text-center">
                  WhatsApp
                  <span className="block text-[10px] font-normal text-success">($0.0095)</span>
                </th>
                <th className="px-4 py-3">Waterfall Execution Logic</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {events.map((evt) => (
                <tr key={evt.id} className="transition-colors hover:bg-surface-container-low/60">
                  <td className="px-4 py-3.5 font-mono font-semibold text-on-surface-variant">
                    {evt.id}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-on-surface">{evt.name}</div>
                    <div className="mt-0.5 text-xs text-on-surface-variant">{evt.description}</div>
                  </td>
                  <td className="px-3 py-3.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`${evt.name} Live Socket`}
                      checked={evt.channels.socket}
                      onChange={() => toggleChannel(evt.id, 'socket')}
                      className="size-4 cursor-pointer rounded border-input accent-primary"
                    />
                  </td>
                  <td className="px-3 py-3.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`${evt.name} Web Push`}
                      checked={evt.channels.webPush}
                      onChange={() => toggleChannel(evt.id, 'webPush')}
                      className="size-4 cursor-pointer rounded border-input accent-primary"
                    />
                  </td>
                  <td className="px-3 py-3.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`${evt.name} Email SES`}
                      checked={evt.channels.email}
                      onChange={() => toggleChannel(evt.id, 'email')}
                      className="size-4 cursor-pointer rounded border-input accent-primary"
                    />
                  </td>
                  <td className="px-3 py-3.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`${evt.name} WhatsApp`}
                      checked={evt.channels.whatsapp}
                      onChange={() => toggleChannel(evt.id, 'whatsapp')}
                      className="size-4 cursor-pointer rounded border-input accent-primary"
                    />
                  </td>
                  <td className="px-4 py-3.5 text-xs text-on-surface-variant">
                    {evt.waterfallRule}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
