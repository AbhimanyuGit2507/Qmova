import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, GitBranch, Layers, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi, fetchSa } from '@/lib/api';
import {
  formatMinorMoney,
  getErrorMessage,
  SaBlueprint,
  SaTenantProfile,
} from '@/lib/super-admin';
import {
  Badge,
  Button,
  EmptyState,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Select,
  SelectItem,
} from '@/components/ui';

export function TenantFlowsTab({ tenant }: { tenant: SaTenantProfile }) {
  const queryClient = useQueryClient();
  const [selectedBlueprintId, setSelectedBlueprintId] = useState('');

  const serviceFlows = tenant.serviceFlows || [];
  const services = tenant.services || [];

  const { data: blueprints = [] } = useQuery<SaBlueprint[]>({
    queryKey: ['super-admin-blueprints'],
    queryFn: () => fetchSa<SaBlueprint[]>('/super-admin/blueprints', []),
  });

  const applyBlueprintMutation = useMutation({
    mutationFn: (blueprintId: string) =>
      fetchApi(`/super-admin/blueprints/${blueprintId}/push-to-tenant`, {
        method: 'POST',
        body: JSON.stringify({ tenantId: tenant.id }),
      }),
    onSuccess: () => {
      toast.success('Applied workflow blueprint to workspace');
      setSelectedBlueprintId('');
      queryClient.invalidateQueries({ queryKey: ['super-admin-tenant', tenant.id] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to push blueprint')),
  });

  return (
    <div className="space-y-5">
      <SectionCard>
        <SectionCardHeader
          title={`Booking & Service Flows (${serviceFlows.length})`}
          description="Configured customer journey pipelines, payment timing, check-in rules, and step templates."
          icon={<GitBranch />}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-[220px]">
                <Select
                  value={selectedBlueprintId}
                  onValueChange={(v) => setSelectedBlueprintId(v || '')}
                  placeholder="Push industry blueprint..."
                >
                  {blueprints.map((bp) => (
                    <SelectItem key={bp.id} value={bp.id}>
                      {bp.name} ({bp.steps?.length || 0} steps)
                    </SelectItem>
                  ))}
                </Select>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={!selectedBlueprintId}
                loading={applyBlueprintMutation.isPending}
                onClick={() => selectedBlueprintId && applyBlueprintMutation.mutate(selectedBlueprintId)}
              >
                <Sparkles className="size-3.5" />
                <span>Push Blueprint</span>
              </Button>
            </div>
          }
        />

        <SectionCardBody className="space-y-3">
          {serviceFlows.length === 0 ? (
            <EmptyState
              icon={<GitBranch />}
              title="No custom service flows configured"
              description="Push a blueprint above or create workflows inside the tenant workspace."
            />
          ) : (
            serviceFlows.map((flow) => (
              <div
                key={flow.id}
                className="rounded-xl border border-border bg-surface-container-low p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-on-surface">{flow.name}</p>
                      <Badge tone={flow.isActive ? 'success' : 'neutral'} size="sm" dot>
                        {flow.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                      <Badge tone="neutral" size="sm">{flow.serviceName}</Badge>
                    </div>
                    {flow.description && (
                      <p className="mt-1 text-xs text-on-surface-variant">{flow.description}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-on-surface-variant">
                    <Badge tone="neutral" size="sm">Pay: {flow.paymentTiming}</Badge>
                    <Badge tone="neutral" size="sm">Mode: {flow.checkinPayMode}</Badge>
                    <Badge tone="info" size="sm">{(flow.visitsCount || 0).toLocaleString()} visits</Badge>
                  </div>
                </div>

                {flow.steps && flow.steps.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {flow.steps.map((step, idx) => (
                      <React.Fragment key={step.id}>
                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs">
                          <span className="font-mono text-[10px] font-semibold text-primary">
                            {step.stepOrder ?? idx + 1}
                          </span>
                          <span className="font-medium text-on-surface">{step.name}</span>
                          <span className="text-[10px] text-on-surface-variant">
                            ({step.trigger === 'AUTO_ON_PREV_COMPLETE' ? 'Auto' : 'Manual'})
                          </span>
                        </div>
                        {idx < flow.steps.length - 1 && (
                          <ArrowRight className="size-3.5 text-on-surface-variant shrink-0" />
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </SectionCardBody>
      </SectionCard>

      <SectionCard>
        <SectionCardHeader
          title={`Configured Services (${services.length})`}
          description="Services available for queue walk-ins, self-serve booking, and payment collection."
          icon={<Layers />}
        />
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tenant services">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
              <tr>
                <th className="px-4 py-2.5 font-medium">Service Name</th>
                <th className="px-4 py-2.5 font-medium">Duration</th>
                <th className="px-4 py-2.5 font-medium">Appointments</th>
                <th className="px-4 py-2.5 font-medium text-right">Fee</th>
                <th className="px-4 py-2.5 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {services.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-on-surface-variant">
                    No services configured yet.
                  </td>
                </tr>
              ) : (
                services.map((s) => (
                  <tr key={s.id} className="hover:bg-surface-container-low/60 transition-colors">
                    <td className="px-4 py-2.5 font-medium text-on-surface">{s.name}</td>
                    <td className="px-4 py-2.5 text-on-surface-variant tabular-nums">{s.expectedDuration} min</td>
                    <td className="px-4 py-2.5 text-on-surface-variant">
                      {s.allowAppointments ? 'Walk-in + Scheduled' : 'Walk-in Queue Only'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-on-surface">
                      {s.requiresPayment && s.basePrice ? formatMinorMoney(s.basePrice, s.priceCurrency) : 'Free'}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Badge tone={s.isArchived ? 'neutral' : 'success'} size="sm">
                        {s.isArchived ? 'Archived' : 'Active'}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
