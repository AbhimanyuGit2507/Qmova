import * as React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Sparkles, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { Badge, Button, Card, CardContent, Field, Notice, Textarea } from '@/components/ui';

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

const STAGE_TYPES = ['SERVICE', 'CHECKPOINT', 'COLLECTION', 'WAITING_PERIOD', 'NOTIFICATION', 'PAYMENT', 'FORM'];
const TRIGGERS = ['AUTOMATIC', 'MANUAL_STAFF', 'MANUAL_CUSTOMER', 'SCHEDULED', 'CONDITION'];

const PROMPT_PRESETS: Record<string, string[]> = {
  healthcare: [
    'Check-in at reception, nurse vitals, doctor consultation, lab test, pharmacy pickup, checkout.',
    'Online deposit, short allergy intake form, quick vaccination bay, 15-minute observation.',
  ],
  beauty_and_wellness: [
    'Check-in, stylist consultation, wash, colour processing wait, cut & finish, pay at desk.',
    'Door QR check-in, next open barber chair, payment at counter.',
  ],
  food_and_beverage: [
    'Door QR waitlist, host seats table, order taken, kitchen prep, served, bill & receipt.',
    'Order placed at counter, kitchen prep, ready-for-pickup alert, collection.',
  ],
  automotive_and_mechanical: [
    'Drop-off & intake form, diagnosis & quote approval, workshop bay, quality check, ready & pay.',
    'Express door QR check-in, tyre bay service, payment & keys collection.',
  ],
  finance_and_insurance: [
    'Door QR service choice, ID document check, advisor counter, compliance review, card handover.',
    'Quick teller check-in, teller window service, completion receipt.',
  ],
  events_and_invitations: [
    'Gate QR check-in, usher seating, dinner meal redemption, drink credits, exit gift bag.',
    'VIP gate scan, badge & kit pickup, lunch counter redemption.',
  ],
  retail_and_commerce: [
    'Door QR check-in, eye test or consultation, frame selection, payment, collection 5 days later.',
    'Walk-in QR queue, fitting room consultation, checkout.',
  ],
};

const DEFAULT_PRESETS = [
  'Check-in at the door, quick intake form, main service desk, payment, pickup or receipt.',
  'Walk-in QR ticket, consultation, preparation wait period, final handover.',
];

interface Props {
  serviceId: string;
  offeringName: string;
  industryKey?: string;
  onDismiss: () => void;
}

/**
 * Optional AI journey drafter with one-click industry prompts.
 * Preserves all rich AI-generated step fields (PAYMENT, instructions, timers, outcomes).
 */
export function AiSetupCard({ serviceId, offeringName, industryKey, onDismiss }: Props) {
  const queryClient = useQueryClient();
  const [prompt, setPrompt] = React.useState('');
  const [draft, setDraft] = React.useState<{ name?: string; steps: AiStep[] } | null>(null);
  const presets = (industryKey && PROMPT_PRESETS[industryKey]) || DEFAULT_PRESETS;

  const generate = useMutation({
    mutationFn: () =>
      fetchApi('/ai-setup/generate-flow', {
        method: 'POST',
        body: JSON.stringify({ prompt: `Offering: ${offeringName}. ${prompt.trim()}` }),
      }),
    onSuccess: (res: AnyFixMe) => {
      const steps: AiStep[] = Array.isArray(res?.steps)
        ? res.steps.filter((s: AiStep) => s && typeof s.name === 'string' && s.name.trim())
        : [];
      if (steps.length === 0) {
        toast.error('The AI did not suggest any stages. Try adding a bit more detail.');
        return;
      }
      setDraft({ name: res.name, steps });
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
        order += 1;
        await fetchApi(`/service-flows/${flow.id}/steps`, {
          method: 'POST',
          body: JSON.stringify({
            stepOrder: order,
            name: s.name.trim(),
            ...(s.description ? { description: s.description } : {}),
            type: STAGE_TYPES.includes(s.type ?? '') ? s.type : 'SERVICE',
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
      toast.success('AI stages added! You can tweak them anytime under Services.');
      onDismiss();
    },
  });

  const error = (generate.error || apply.error) as AnyFixMe;

  return (
    <Card className="border-amber-200/80 bg-gradient-to-br from-amber-50/70 via-white to-white">
      <CardContent className="flex flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#06141D] text-[#F5A623]">
              <Sparkles className="size-4" aria-hidden />
            </span>
            <div>
              <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold text-on-surface">
                Let AI draft your visit stages <Badge size="sm">Optional</Badge>
              </h2>
              <p className="mt-0.5 text-sm text-on-surface-variant">
                Pick a template below or describe your floor in plain English.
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
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/70 bg-white px-3 py-1.5 text-left text-xs font-medium text-on-surface transition-colors hover:border-[#F5A623] hover:bg-amber-50"
                >
                  <Wand2 className="size-3 shrink-0 text-[#D97706]" aria-hidden />
                  <span className="line-clamp-1">{p}</span>
                </button>
              ))}
            </div>
            <Field label="How does a visit work?">
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={2}
                placeholder="Check-in, vitals, consultation, lab test, pharmacy pickup..."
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
            <p className="text-sm font-medium text-on-surface">
              Suggested flow{draft.name ? `: ${draft.name}` : ''}
            </p>
            <ol className="flex flex-col gap-1.5">
              {draft.steps.map((s, i) => (
                <li
                  key={`${s.name}-${i}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border bg-white px-3 py-2 text-sm"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span aria-hidden className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#06141D] text-[10px] font-bold text-[#F5A623]">
                      {i + 1}
                    </span>
                    <span className="truncate font-medium text-on-surface">{s.name}</span>
                  </span>
                  {s.type && (
                    <span className="shrink-0 rounded bg-surface-container-low px-2 py-0.5 font-mono text-[10px] uppercase text-on-surface-variant">
                      {s.type.replace('_', ' ')}
                    </span>
                  )}
                </li>
              ))}
            </ol>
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
      </CardContent>
    </Card>
  );
}
