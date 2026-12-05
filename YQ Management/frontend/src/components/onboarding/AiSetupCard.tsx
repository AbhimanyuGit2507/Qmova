import * as React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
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
}

const STAGE_TYPES = ['SERVICE', 'CHECKPOINT', 'COLLECTION', 'WAITING_PERIOD', 'NOTIFICATION', 'FORM'];
const TRIGGERS = ['AUTOMATIC', 'MANUAL_STAFF', 'MANUAL_CUSTOMER', 'SCHEDULED', 'CONDITION'];

interface Props {
  serviceId: string;
  offeringName: string;
  onDismiss: () => void;
}

/**
 * Optional and skippable: describe how a visit works and AI drafts the stages.
 * Nothing is saved until the owner clicks Add. Never blocks finishing setup.
 */
export function AiSetupCard({ serviceId, offeringName, onDismiss }: Props) {
  const queryClient = useQueryClient();
  const [prompt, setPrompt] = React.useState('');
  const [draft, setDraft] = React.useState<{ name?: string; steps: AiStep[] } | null>(null);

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
        toast.error('The AI did not suggest any stages. Try describing the steps in more detail.');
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
        // Only fields the API accepts, with the types it allows here.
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
          }),
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['service-flows'] });
      queryClient.invalidateQueries({ queryKey: ['service-flow-by-service', serviceId] });
      toast.success('Stages added. You can edit them from the offering.');
      onDismiss();
    },
  });

  const error = (generate.error || apply.error) as AnyFixMe;

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Sparkles className="size-4" aria-hidden />
            </span>
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-on-surface">
                Let AI draft your stages <Badge size="sm">Optional</Badge>
              </h2>
              <p className="mt-0.5 text-sm text-on-surface-variant">
                Describe what happens during a visit, for example check-in, triage, consultation, payment.
              </p>
            </div>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={onDismiss}>
            Skip
          </Button>
        </div>

        {!draft ? (
          <>
            <Field label="How does a visit work?">
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={3}
                placeholder="Customers check in, wait for a stylist, get a wash, then a cut, then pay at the till."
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
                <Sparkles className="size-4" aria-hidden /> Suggest stages
              </Button>
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm font-medium text-on-surface">Suggested stages</p>
            <ol className="flex flex-col gap-1.5">
              {draft.steps.map((s, i) => (
                <li key={`${s.name}-${i}`} className="flex items-center gap-3 rounded-lg bg-surface-container-low px-3 py-2 text-sm">
                  <span aria-hidden className="text-xs font-semibold text-on-surface-variant">
                    {i + 1}
                  </span>
                  <span className="text-on-surface">{s.name}</span>
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap gap-2">
              <Button type="button" loading={apply.isPending} onClick={() => apply.mutate()}>
                Add these stages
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
