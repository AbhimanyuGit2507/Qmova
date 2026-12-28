import * as React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Info, Sparkles, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { Badge, Button, Field, Notice, Textarea } from '@/components/ui';

interface AiStep {
  name: string;
  description?: string;
  type?: string;
  trigger?: string;
  isOptional?: boolean;
  isRepeatable?: boolean;
  requiresQrScan?: boolean;
  requiresStaffAction?: boolean;
  customerInstruction?: string;
  staffInstruction?: string;
  locationDescription?: string;
  deferredByMinutes?: number;
  outcomeOptions?: string[];
}

const STAGE_TYPES = ['SERVICE', 'CHECKPOINT', 'COLLECTION', 'WAITING_PERIOD', 'NOTIFICATION', 'FORM'];
const TRIGGERS = ['AUTOMATIC', 'MANUAL_STAFF', 'MANUAL_CUSTOMER', 'SCHEDULED', 'CONDITION'];

const PROMPT_PRESETS: Record<string, string[]> = {
  healthcare: [
    'Check in at reception, nurse, doctor, lab test, pharmacy.',
    'Short allergy form, vaccination, then wait 15 minutes.',
  ],
  beauty_and_wellness: [
    'Check in, talk about the colour, colour, wait 35 minutes, wash, cut and finish.',
    'Check in, next free barber, pay.',
  ],
  food_and_beverage: [
    'Wait for a table, seated, order taken, food made, served.',
    'Order at the counter, food made, ready to collect.',
  ],
  automotive_and_mechanical: [
    'Drop-off with a short form, check and quote, repair, quality check, ready to collect.',
    'Quick job while they wait: check in, repair, pay.',
  ],
  finance_and_insurance: [
    'Choose a service, ID check, adviser, second check, card handed over.',
    'Check in, teller, receipt.',
  ],
  events_and_invitations: [
    'Scan at the gate, seat, meal, two drinks, gift bag at the exit.',
    'VIP gate, badge and welcome pack, lunch.',
  ],
  retail_and_commerce: [
    'Check in, advice, order, collect 5 days later.',
    'Join the line, fitting room, pay.',
  ],
};

const DEFAULT_PRESETS = [
  'Check in, short form, service, receipt.',
  'Take a ticket, talk to someone, wait while it is made, collect.',
];

interface Props {
  serviceId: string;
  offeringName: string;
  industryKey?: string;
  onDismiss: () => void;
}

/**
 * Optional AI journey drafter with one-click industry prompts.
 * Filters out PAYMENT/CHECK_IN/CHECK_OUT stages since payment timing is a
 * flow-level setting and bookends are added automatically by the backend.
 */
export function AiSetupCard({ serviceId, offeringName, industryKey, onDismiss }: Props) {
  const queryClient = useQueryClient();
  const [prompt, setPrompt] = React.useState('');
  const [draft, setDraft] = React.useState<{
    name?: string;
    steps: AiStep[];
    suggestedPaymentTiming?: 'CHECK_IN' | 'CHECK_OUT' | 'NONE';
  } | null>(null);
  const presets = (industryKey && PROMPT_PRESETS[industryKey]) || DEFAULT_PRESETS;

  const generate = useMutation({
    mutationFn: () =>
      fetchApi('/ai-setup/generate-flow', {
        method: 'POST',
        body: JSON.stringify({ prompt: `Offering: ${offeringName}. ${prompt.trim()}` }),
      }),
    onSuccess: (res: AnyFixMe) => {
      let inferredPayment: 'CHECK_IN' | 'CHECK_OUT' | 'NONE' =
        res?.suggestedPaymentTiming === 'CHECK_IN' || res?.suggestedPaymentTiming === 'CHECK_OUT'
          ? res.suggestedPaymentTiming
          : 'NONE';

      const steps: AiStep[] = Array.isArray(res?.steps)
        ? res.steps
            .filter((s: AiStep) => {
              if (!s || typeof s.name !== 'string' || !s.name.trim()) return false;
              const upperType = String(s.type || '').toUpperCase();
              if (upperType === 'PAYMENT') {
                if (inferredPayment === 'NONE') inferredPayment = 'CHECK_OUT';
                return false;
              }
              if (upperType === 'CHECK_IN' || upperType === 'CHECK_OUT') {
                return false;
              }
              return true;
            })
            .map((s: AiStep) => ({
              ...s,
              type: STAGE_TYPES.includes(String(s.type || '').toUpperCase())
                ? String(s.type).toUpperCase()
                : 'SERVICE',
            }))
        : [];

      if (steps.length === 0) {
        toast.error('The AI did not suggest any stages. Try adding a bit more detail.');
        return;
      }
      setDraft({ name: res.name, steps, suggestedPaymentTiming: inferredPayment });
    },
  });

  const apply = useMutation({
    mutationFn: async () => {
      if (!draft) return;
      let flow: AnyFixMe = await fetchApi(`/service-flows/by-service/${serviceId}`).catch(() => null);
      if (!flow) {
        flow = await fetchApi('/service-flows', {
          method: 'POST',
          body: JSON.stringify({ name: draft.name || offeringName, serviceId }),
        });
      }
      const existing: AnyFixMe[] = Array.isArray(flow.steps) ? flow.steps : [];
      let order = existing.reduce((m, s) => Math.max(m, s.stepOrder ?? 0), 0);
      for (const s of draft.steps) {
        const safeType = STAGE_TYPES.includes(String(s.type || '').toUpperCase())
          ? String(s.type).toUpperCase()
          : 'SERVICE';
        order += 1;
        await fetchApi(`/service-flows/${flow.id}/steps`, {
          method: 'POST',
          body: JSON.stringify({
            stepOrder: order,
            name: s.name.trim(),
            ...(s.description ? { description: s.description } : {}),
            type: safeType,
            trigger: TRIGGERS.includes(s.trigger ?? '') ? s.trigger : 'MANUAL_STAFF',
            isOptional: Boolean(s.isOptional),
            isRepeatable: Boolean(s.isRepeatable),
            requiresQrScan: Boolean(s.requiresQrScan),
            requiresStaffAction: Boolean(s.requiresStaffAction),
            ...(s.customerInstruction ? { customerInstruction: s.customerInstruction } : {}),
            ...(s.staffInstruction ? { staffInstruction: s.staffInstruction } : {}),
            ...(s.locationDescription ? { locationDescription: s.locationDescription } : {}),
            ...(typeof s.deferredByMinutes === 'number' && s.deferredByMinutes > 0
              ? { deferredByMinutes: Math.round(s.deferredByMinutes) }
              : {}),
            ...(Array.isArray(s.outcomeOptions) && s.outcomeOptions.length > 0
              ? { outcomeOptions: s.outcomeOptions.filter((o) => typeof o === 'string' && o.trim()) }
              : {}),
          }),
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['service-flows'] });
      queryClient.invalidateQueries({ queryKey: ['service-flow-by-service', serviceId] });
      toast.success('AI stages added! You can fine-tune them anytime under Services.');
      onDismiss();
    },
  });

  const error = (generate.error || apply.error) as AnyFixMe;

  return (
    <div className="rounded-2xl border border-[#FFC629]/35 bg-[#FFFCF0] p-5">
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#090E20] text-[#FFC629]">
              <Sparkles className="size-4" aria-hidden />
            </span>
            <div>
              <h2 className="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-[#0E1733]">
                Let AI draft your visit stages <Badge size="sm">Optional</Badge>
              </h2>
              <p className="mt-0.5 text-[13px] text-[#45506E]">
                Pick a template below or tell us how a visit goes in your own words.
              </p>
            </div>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={onDismiss}>
            Skip
          </Button>
        </div>

        {!draft ? (
          <>
            <div className="flex flex-wrap gap-2">
              {presets.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPrompt(p)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#FFC629]/40 bg-white px-3 py-1.5 text-left text-xs font-medium text-[#0E1733] transition-colors hover:border-[#FFC629] hover:bg-[#FFF8DC]"
                >
                  <Wand2 className="size-3 shrink-0 text-[#14245C]" aria-hidden />
                  <span className="line-clamp-1">{p}</span>
                </button>
              ))}
            </div>
            <Field label="How does a visit work?">
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={2}
                placeholder={presets[0]}
              />
            </Field>
            <div>
              <Button
                type="button"
                variant="secondary"
                loading={generate.isPending}
                disabled={prompt.trim().length < 10}
                onClick={() => generate.mutate()}
              >
                <Sparkles className="size-4" aria-hidden /> Draft stages with AI
              </Button>
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm font-semibold text-[#0E1733]">
              Suggested flow{draft.name ? `: ${draft.name}` : ''}
            </p>
            <ol className="flex flex-col gap-1.5">
              {draft.steps.map((s, i) => (
                <li
                  key={`${s.name}-${i}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#D5DCEC] bg-white px-3.5 py-2.5 text-sm"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden
                      className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#090E20] text-[10px] font-bold text-[#FFC629]"
                    >
                      {i + 1}
                    </span>
                    <span className="truncate font-medium text-[#0E1733]">{s.name}</span>
                  </span>
                  {s.type && (
                    <span className="shrink-0 rounded-full bg-[#F6F8FC] px-2.5 py-0.5 font-mono text-[10px] uppercase text-[#45506E]">
                      {s.type.replace('_', ' ')}
                    </span>
                  )}
                </li>
              ))}
            </ol>
            {draft.suggestedPaymentTiming && draft.suggestedPaymentTiming !== 'NONE' && (
              <p className="flex items-start gap-2 rounded-xl border border-[#D5DCEC] bg-white px-3 py-2 text-xs text-[#45506E]">
                <Info className="mt-0.5 size-3.5 shrink-0 text-[#14245C]" aria-hidden />
                <span>
                  Payment isn&apos;t a separate stage — turn on payment at{' '}
                  <strong>{draft.suggestedPaymentTiming === 'CHECK_IN' ? 'check-in' : 'check-out'}</strong> under
                  Services &rarr; Visit Flow anytime.
                </span>
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="button" loading={apply.isPending} onClick={() => apply.mutate()}>
                Add {draft.steps.length} stages
              </Button>
              <Button type="button" variant="ghost" disabled={apply.isPending} onClick={() => setDraft(null)}>
                Start over
              </Button>
            </div>
          </div>
        )}

        {error && (
          <Notice tone="danger" title="That did not work">
            {error.message || 'The AI helper is unavailable right now. You can skip this and set stages up later.'}
          </Notice>
        )}
      </div>
    </div>
  );
}
