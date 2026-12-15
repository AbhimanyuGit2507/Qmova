import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2, Save, Zap } from 'lucide-react';
import { fetchApi } from '../../../lib/api';
import {
  INACTIVE_MATRIX_EVENTS,
  MATRIX_EVENTS,
  type OperationalEventRow,
} from '../../../lib/customer-messages';
import {
  Badge,
  Button,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
} from '../../ui';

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
  const [events, setEvents] = useState<OperationalEventRow[]>(MATRIX_EVENTS);

  // load saved values once per fetch (render-time, no effect)
  const [loadedFrom, setLoadedFrom] = useState<unknown>(null);
  if (matrixData && matrixData !== loadedFrom) {
    setLoadedFrom(matrixData);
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
    setEvents(
      MATRIX_EVENTS.map((e) => {
        const override = matrixData.eventOverrides?.[e.id];
        return override ? { ...e, channels: { ...e.channels, ...override.channels } } : e;
      }),
    );
  }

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
          title="Advanced channel matrix"
          description="Pick channels per event. Greyed rows are not sent by Qmova yet."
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
              Save matrix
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
              {events.map((evt) => {
                const inactive = INACTIVE_MATRIX_EVENTS.has(evt.id);
                return (
                <tr
                  key={evt.id}
                  className={inactive ? 'opacity-60' : 'transition-colors hover:bg-surface-container-low/60'}
                >
                  <td className="px-4 py-3.5 font-mono font-semibold text-on-surface-variant">
                    {evt.id}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-on-surface">
                      {evt.name}
                      {inactive && (
                        <Badge tone="neutral" size="sm" className="ml-2">
                          Not active yet
                        </Badge>
                      )}
                    </div>
                    <div className="mt-0.5 text-xs text-on-surface-variant">{evt.description}</div>
                  </td>
                  <td className="px-3 py-3.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`${evt.name} Live Socket`}
                      checked={evt.channels.socket}
                      onChange={() => toggleChannel(evt.id, 'socket')}
                      disabled={inactive}
                      className="size-4 cursor-pointer rounded border-input accent-primary"
                    />
                  </td>
                  <td className="px-3 py-3.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`${evt.name} Web Push`}
                      checked={evt.channels.webPush}
                      onChange={() => toggleChannel(evt.id, 'webPush')}
                      disabled={inactive}
                      className="size-4 cursor-pointer rounded border-input accent-primary"
                    />
                  </td>
                  <td className="px-3 py-3.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`${evt.name} Email SES`}
                      checked={evt.channels.email}
                      onChange={() => toggleChannel(evt.id, 'email')}
                      disabled={inactive}
                      className="size-4 cursor-pointer rounded border-input accent-primary"
                    />
                  </td>
                  <td className="px-3 py-3.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`${evt.name} WhatsApp`}
                      checked={evt.channels.whatsapp}
                      onChange={() => toggleChannel(evt.id, 'whatsapp')}
                      disabled={inactive}
                      className="size-4 cursor-pointer rounded border-input accent-primary"
                    />
                  </td>
                  <td className="px-4 py-3.5 text-xs text-on-surface-variant">
                    {evt.waterfallRule}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
