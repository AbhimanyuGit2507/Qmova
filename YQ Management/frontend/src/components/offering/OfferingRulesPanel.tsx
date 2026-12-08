import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { Badge, Button, Field, Input, Notice } from '@/components/ui';
import { NativeSelect, SectionHeading, SwitchRow } from './controls';
import type { OfferingDraft, OfferingErrors } from './offering-model';

interface Props {
  draft: OfferingDraft;
  patch: (p: Partial<OfferingDraft>) => void;
  errors: OfferingErrors;
  serviceId?: string;
}

interface CancellationPolicyRecord {
  id: string;
  serviceId: string | null;
  freeCancelWindowHours: number;
  lateCancelFeeType: 'PERCENT' | 'FIXED';
  lateCancelFeeValue: number;
  noShowFeeType: 'PERCENT' | 'FIXED';
  noShowFeeValue: number;
  depositPercent: number;
  isActive: boolean;
}

/** Staff routing, wait-time escalation, cancellation policy, and notifications. */
export function OfferingRulesPanel({ draft, patch, errors, serviceId }: Props) {
  const queryClient = useQueryClient();

  const { data: users = [] } = useQuery<AnyFixMe[] | null>({
    queryKey: ['users'],
    queryFn: () => fetchApi('/users'),
    staleTime: 60_000,
  });
  const phoneUsers = (Array.isArray(users) ? users : []).filter((u) => u.phone);

  const { data: policies = [] } = useQuery<CancellationPolicyRecord[]>({
    queryKey: ['cancellation-policies'],
    queryFn: () => fetchApi('/cancellation-policies').catch(() => []),
    enabled: Boolean(serviceId),
    staleTime: 30_000,
  });

  const serviceOverride = React.useMemo(
    () => (Array.isArray(policies) ? policies.find((p) => p.serviceId === serviceId) || null : null),
    [policies, serviceId],
  );
  const defaultPolicy = React.useMemo(
    () => (Array.isArray(policies) ? policies.find((p) => p.serviceId === null) || null : null),
    [policies],
  );
  const sourcePolicy = serviceOverride ?? defaultPolicy;

  const [policyEdits, setPolicyEdits] = React.useState<{
    freeCancelWindowHours?: string;
    lateCancelFeeType?: 'PERCENT' | 'FIXED';
    lateCancelFeeValue?: string;
    noShowFeeType?: 'PERCENT' | 'FIXED';
    noShowFeeValue?: string;
    depositPercent?: string;
    isActive?: boolean;
  }>({});

  const policyForm = {
    freeCancelWindowHours: policyEdits.freeCancelWindowHours ?? String(sourcePolicy?.freeCancelWindowHours ?? 24),
    lateCancelFeeType: policyEdits.lateCancelFeeType ?? (sourcePolicy?.lateCancelFeeType ?? 'PERCENT'),
    lateCancelFeeValue: policyEdits.lateCancelFeeValue ?? String(sourcePolicy?.lateCancelFeeValue ?? 0),
    noShowFeeType: policyEdits.noShowFeeType ?? (sourcePolicy?.noShowFeeType ?? 'PERCENT'),
    noShowFeeValue: policyEdits.noShowFeeValue ?? String(sourcePolicy?.noShowFeeValue ?? 0),
    depositPercent: policyEdits.depositPercent ?? String(sourcePolicy?.depositPercent ?? 0),
    isActive: policyEdits.isActive ?? (sourcePolicy?.isActive ?? true),
  };

  const patchPolicy = (p: Partial<typeof policyEdits>) =>
    setPolicyEdits((prev) => ({ ...prev, ...p }));

  const savePolicyMutation = useMutation({
    mutationFn: () =>
      fetchApi(`/cancellation-policies/services/${serviceId}`, {
        method: 'PUT',
        body: JSON.stringify({
          freeCancelWindowHours: Number(policyForm.freeCancelWindowHours) || 0,
          lateCancelFeeType: policyForm.lateCancelFeeType,
          lateCancelFeeValue: Number(policyForm.lateCancelFeeValue) || 0,
          noShowFeeType: policyForm.noShowFeeType,
          noShowFeeValue: Number(policyForm.noShowFeeValue) || 0,
          depositPercent: Math.min(100, Math.max(0, Number(policyForm.depositPercent) || 0)),
          isActive: policyForm.isActive,
        }),
      }),
    onSuccess: () => {
      setPolicyEdits({});
      queryClient.invalidateQueries({ queryKey: ['cancellation-policies'] });
      toast.success('Cancellation & deposit policy saved');
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to save policy');
    },
  });

  const resetPolicyMutation = useMutation({
    mutationFn: () =>
      fetchApi(`/cancellation-policies/services/${serviceId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      setPolicyEdits({});
      queryClient.invalidateQueries({ queryKey: ['cancellation-policies'] });
      toast.success('Reverted to workspace default policy');
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Could not revert policy');
    },
  });

  const onSlaModeChange = (slaMode: string) => {
    if (slaMode === 'Standard') patch({ slaMode, warningThresholdMins: '15', breachThresholdMins: '30' });
    else if (slaMode === 'Urgent') patch({ slaMode, warningThresholdMins: '5', breachThresholdMins: '15' });
    else patch({ slaMode });
  };

  const addPhone = (phone: string) => {
    const current = draft.escalationPhones.trim();
    if (current.includes(phone)) return;
    patch({ escalationPhones: current ? `${current}, ${phone}` : phone });
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <SectionHeading title="Staff routing" />
        <Field
          label="Required skills"
          hint="Comma separated. Only staff with these skills are assigned to this offering."
        >
          <Input
            value={draft.requiredSkills}
            onChange={(e) => patch({ requiredSkills: e.target.value })}
            placeholder="e.g. Spanish, Advanced certification"
          />
        </Field>
        <Field
          label="No-show limit (minutes)"
          error={errors.maxOverdueMinutes}
          hint="Unattended visits are marked No-show after this long. Use 0 to turn it off."
        >
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            max={1440}
            value={draft.maxOverdueMinutes}
            onChange={(e) => patch({ maxOverdueMinutes: e.target.value })}
            className="max-w-48"
          />
        </Field>
      </section>

      <section className="flex flex-col gap-3">
        <SectionHeading
          title="Wait-time escalation"
          description="Alert your team when customers wait longer than expected."
        />
        <Field label="Escalation level">
          <NativeSelect value={draft.slaMode} onChange={(e) => onSlaModeChange(e.target.value)} className="max-w-sm">
            <option value="Disabled">Off</option>
            <option value="Standard">Standard (warn at 15 min, breach at 30)</option>
            <option value="Urgent">Urgent (warn at 5 min, breach at 15)</option>
            <option value="Custom">Custom limits</option>
          </NativeSelect>
        </Field>
        {draft.slaMode !== 'Disabled' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Warn after (minutes)" error={errors.warningThresholdMins}>
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                value={draft.warningThresholdMins}
                onChange={(e) => patch({ warningThresholdMins: e.target.value })}
                disabled={draft.slaMode !== 'Custom'}
              />
            </Field>
            <Field label="Breach after (minutes)" error={errors.breachThresholdMins}>
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                value={draft.breachThresholdMins}
                onChange={(e) => patch({ breachThresholdMins: e.target.value })}
                disabled={draft.slaMode !== 'Custom'}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Phone numbers to alert" hint="Comma separated, with country code.">
                <Input
                  value={draft.escalationPhones}
                  onChange={(e) => patch({ escalationPhones: e.target.value })}
                  placeholder="+27 82 123 4567, +27 83 765 4321"
                />
              </Field>
              {phoneUsers.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {phoneUsers.map((u) => (
                    <Button key={u.id} type="button" variant="secondary" size="xs" onClick={() => addPhone(u.phone)}>
                      Add {u.name || u.fullName || 'team member'}
                    </Button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionHeading
            title="Cancellation & deposit policy"
            description="Charge a late cancellation or no-show fee, or request a booking deposit."
          />
          {serviceId && (
            <Badge tone={serviceOverride ? 'info' : 'neutral'} size="sm">
              {serviceOverride ? 'Service override' : defaultPolicy ? 'Inheriting workspace default' : 'No fees configured'}
            </Badge>
          )}
        </div>

        {!serviceId ? (
          <Notice tone="info">
            Save this offering first to customize a service-specific cancellation and deposit policy.
          </Notice>
        ) : (
          <div className="space-y-4 rounded-xl border border-border bg-surface-container-low p-4">
            <SwitchRow
              label="Enable cancellation & no-show fees"
              description="When disabled, customers can cancel without penalty charges."
              checked={policyForm.isActive}
              onCheckedChange={(isActive) => patchPolicy({ isActive })}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Free cancellation window (hours)" hint="Hours before start with 0 fee.">
                <Input
                  type="number"
                  min={0}
                  max={720}
                  value={policyForm.freeCancelWindowHours}
                  onChange={(e) => patchPolicy({ freeCancelWindowHours: e.target.value })}
                />
              </Field>

              <Field label="Booking deposit (%)" hint="Percentage collected upfront (0–100%).">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={policyForm.depositPercent}
                  onChange={(e) => patchPolicy({ depositPercent: e.target.value })}
                />
              </Field>

              <Field label="Late cancellation fee">
                <div className="flex gap-2">
                  <NativeSelect
                    value={policyForm.lateCancelFeeType}
                    onChange={(e) =>
                      patchPolicy({
                        lateCancelFeeType: e.target.value === 'FIXED' ? 'FIXED' : 'PERCENT',
                      })
                    }
                    className="w-28 shrink-0"
                  >
                    <option value="PERCENT">% of price</option>
                    <option value="FIXED">Minor units</option>
                  </NativeSelect>
                  <Input
                    type="number"
                    min={0}
                    value={policyForm.lateCancelFeeValue}
                    onChange={(e) => patchPolicy({ lateCancelFeeValue: e.target.value })}
                  />
                </div>
              </Field>

              <Field label="No-show fee">
                <div className="flex gap-2">
                  <NativeSelect
                    value={policyForm.noShowFeeType}
                    onChange={(e) =>
                      patchPolicy({
                        noShowFeeType: e.target.value === 'FIXED' ? 'FIXED' : 'PERCENT',
                      })
                    }
                    className="w-28 shrink-0"
                  >
                    <option value="PERCENT">% of price</option>
                    <option value="FIXED">Minor units</option>
                  </NativeSelect>
                  <Input
                    type="number"
                    min={0}
                    value={policyForm.noShowFeeValue}
                    onChange={(e) => patchPolicy({ noShowFeeValue: e.target.value })}
                  />
                </div>
              </Field>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {serviceOverride && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  loading={resetPolicyMutation.isPending}
                  onClick={() => resetPolicyMutation.mutate()}
                >
                  Use workspace default
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                loading={savePolicyMutation.isPending}
                onClick={() => savePolicyMutation.mutate()}
              >
                Save Policy
              </Button>
            </div>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <SectionHeading
          title="Customer notifications"
          description="Choose which channels tell customers about this offering."
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SwitchRow
            label="Web push"
            description="Lock-screen alert"
            checked={draft.commWebPush}
            onCheckedChange={(commWebPush) => patch({ commWebPush })}
          />
          <SwitchRow
            label="Email"
            description="With calendar file"
            checked={draft.commEmail}
            onCheckedChange={(commEmail) => patch({ commEmail })}
          />
          <SwitchRow
            label="WhatsApp"
            description="Instant message"
            checked={draft.commWhatsApp}
            onCheckedChange={(commWhatsApp) => patch({ commWhatsApp })}
          />
        </div>
        {draft.commWhatsApp && (
          <SwitchRow
            label="Skip WhatsApp when the customer is watching the live tracker"
            description="Saves paid messages when the customer already sees their status."
            checked={draft.commSkipWhatsAppIfTabActive}
            onCheckedChange={(commSkipWhatsAppIfTabActive) => patch({ commSkipWhatsAppIfTabActive })}
          />
        )}
      </section>
    </div>
  );
}
